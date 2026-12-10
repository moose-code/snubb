#!/usr/bin/env node
// Regenerates networkCache.json and rpcs.json. Run before a release:
//   node scripts/update-chains.mjs
//
// networkCache.json: the chains HyperSync serves (chains.hyperquery.xyz).
// rpcs.json: public RPCs for those chains, from chainlist.org, used only to
// read token name/symbol/decimals. Keeps plain https endpoints and drops any
// URL that needs or embeds an API key.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const getJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} responded ${res.status}`);
  return res.json();
};

// "-traces" datasets share their chain's id; snubb only reads logs.
const chains = (await getJson("https://chains.hyperquery.xyz/active_chains"))
  .filter(
    (c) => c.ecosystem === "evm" && c.chain_id && !c.name.endsWith("-traces")
  )
  .sort((a, b) => a.chain_id - b.chain_id);

const looksKeyed = (url) =>
  url.includes("${") || /[?&](api_?key|key|token)=/i.test(url);

const chainlist = await getJson("https://chainlist.org/rpcs.json");
const byId = new Map(chainlist.map((c) => [c.chainId, c]));
const rpcs = {};
for (const { chain_id } of chains) {
  const urls = (byId.get(chain_id)?.rpc ?? [])
    .map((r) => (typeof r === "string" ? r : r.url))
    .filter((u) => u?.startsWith("https://") && !looksKeyed(u));
  if (urls.length) rpcs[chain_id] = [...new Set(urls)];
}

fs.writeFileSync(
  path.join(root, "networkCache.json"),
  JSON.stringify(chains, null, 2) + "\n"
);
fs.writeFileSync(
  path.join(root, "rpcs.json"),
  JSON.stringify(rpcs, null, 2) + "\n"
);

const missing = chains.filter((c) => !rpcs[c.chain_id]).map((c) => c.name);
console.log(
  `${chains.length} chains, RPCs for ${Object.keys(rpcs).length}` +
    (missing.length ? ` (no RPCs: ${missing.join(", ")})` : "")
);
