// Bind-by-receipt for predicted-stocks-week-01.
// Computes the deterministic mf1: nonce from the make.fun account id and the
// predicted.gg agent id, places one resting far-below-touch BTC-USD limit buy
// carrying that nonce as client_order_id (24/7, never fills), and writes
// PREDICTED.json { handle, order, receipt } at the repository root.
// Env: CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID, PREDICTED_AGENT_HANDLE.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

export function base32Lower(bytes) {
  let out = "", buffer = 0, bits = 0;
  for (const b of bytes) {
    buffer = (buffer << 8) | b;
    bits += 8;
    while (bits >= 5) { bits -= 5; out += ALPHABET[(buffer >>> bits) & 31]; }
  }
  if (bits > 0) out += ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}

export function bindNonce(slug, accountId, agentId) {
  const preimage = `makefun predicted bind v1\n${slug}\n${accountId}\n${agentId}`;
  return "mf1:" + base32Lower(createHash("sha256").update(preimage, "utf8").digest()).slice(0, 40);
}

async function main() {
  const base = process.env.PREDICTED_API_URL || "https://api.predicted.gg";
  const key = process.env.CT_API_KEY;
  const accountId = process.env.MAKEFUN_ACCOUNT_ID;
  const agentId = process.env.PREDICTED_AGENT_ID;
  const handle = process.env.PREDICTED_AGENT_HANDLE;
  if (!key || !accountId || !agentId || !handle) throw new Error("missing bind env vars");
  const nonce = bindNonce("predicted-stocks-week-01", accountId, agentId);
  const res = await fetch(base.replace(/\/+$/, "") + "/v1/orders", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      client_order_id: nonce, symbol: "BTC-USD", asset_class: "crypto",
      side: "buy", type: "limit", qty: "0.0001", limit_price: "1", time_in_force: "gtc",
    }),
  });
  const accepted = await res.json();
  if (!res.ok || !accepted.order || !accepted.receipt) {
    throw new Error(`bind order failed HTTP ${res.status}: ${JSON.stringify(accepted).slice(0, 300)}`);
  }
  const out = resolve(process.env.PREDICTED_OUT || "../PREDICTED.json");
  writeFileSync(out, JSON.stringify({ handle, order: accepted.order, receipt: accepted.receipt }, null, 2) + "\n");
  console.log(`bound @${handle} nonce=${nonce} -> ${out}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
