// Genesis Momentum — live race bot for predicted-stocks-week-01.
//
// One-sentence edge: a trend-gated, drawdown-capped leveraged-ETF momentum
// basket held across the remaining NYSE sessions, sized hot enough to reach
// the paid places in a 1,000+ field but with hard de-risking because the
// MPPM(gamma=10) score punishes variance steeply.
//
// Rules (all constants auditable here):
// - Target notional 130% of equity: TQQQ 42, SPXL 33, SOXL 18, NVDA 22, AAPL 15.
// - Trend gate from SPY's day change (external feed): <= -0.8% scales targets
//   to 45%, <= -0.3% scales to 70%, otherwise full size. No always-in churn:
//   rebalance a symbol only when it drifts > 3% of equity from target.
// - Drawdown brake: equity -4% from the $100k start halves targets,
//   -7% flattens the leveraged ETFs entirely.
// - Final session (2026-12-30) after 18:30Z: scale to 60% to bank variance.
// - At most 6 orders per run, minimum order $500, every order tagged
//   mf1.<commit8>.<n> for repo-to-tape attribution.
//
// Env: CT_API_KEY (never committed), RACE_COMMIT8, optional PREDICTED_API_URL.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const TARGETS = { TQQQ: 0.42, SPXL: 0.33, SOXL: 0.18, NVDA: 0.22, AAPL: 0.15 };
export const LEVERED = new Set(["TQQQ", "SPXL", "SOXL"]);
export const START_EQUITY = 100000;
export const MAX_ORDERS_PER_RUN = 6;
export const MIN_ORDER_USD = 500;
export const DRIFT_BAND = 0.03;

export function trendScale(spyDayChange) {
  if (spyDayChange === null || !Number.isFinite(spyDayChange)) return 0.85;
  if (spyDayChange <= -0.008) return 0.45;
  if (spyDayChange <= -0.003) return 0.7;
  return 1;
}

export function drawdownScale(equity) {
  const dd = equity / START_EQUITY - 1;
  if (dd <= -0.07) return 0;
  if (dd <= -0.04) return 0.5;
  return 1;
}

export function sessionScale(now = new Date()) {
  const iso = now.toISOString();
  if (iso.startsWith("2026-12-30") && iso.slice(11, 16) >= "18:30") return 0.6;
  return 1;
}

/** Pure planner: given equity, positions and SPY day change, list the orders. */
export function planOrders({ equity, positions, spyDayChange, now = new Date() }) {
  const dd = drawdownScale(equity);
  const scale = trendScale(spyDayChange) * sessionScale(now);
  const orders = [];
  for (const [symbol, frac] of Object.entries(TARGETS)) {
    const pos = positions[symbol] ?? { qty: 0, markPrice: null };
    const current = pos.markPrice ? pos.qty * pos.markPrice : 0;
    let target = equity * frac * scale;
    if (dd === 0 && LEVERED.has(symbol)) target = 0;
    else target *= dd === 0 ? 1 : dd;
    const delta = target - current;
    if (Math.abs(delta) < Math.max(MIN_ORDER_USD, equity * DRIFT_BAND)) continue;
    if (delta > 0) {
      orders.push({ symbol, side: "buy", notional: delta.toFixed(2) });
    } else if (pos.qty > 0 && pos.markPrice) {
      const qty = Math.min(pos.qty, Math.abs(delta) / pos.markPrice);
      if (qty * pos.markPrice >= MIN_ORDER_USD || target === 0) {
        orders.push({ symbol, side: "sell", qty: qty.toFixed(6) });
      }
    }
  }
  return orders.slice(0, MAX_ORDERS_PER_RUN);
}

async function api(base, key, path, init = {}) {
  const res = await fetch(base.replace(/\/+$/, "") + path, {
    ...init,
    headers: { accept: "application/json", "content-type": "application/json", authorization: `Bearer ${key}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

async function spyDayChange() {
  try {
    const res = await fetch("https://stooq.com/q/l/?s=spy.us&f=sd2t2ohlcv&h&e=csv");
    const lines = (await res.text()).trim().split("\n");
    const cols = lines[1]?.split(",");
    const open = Number(cols?.[3]);
    const close = Number(cols?.[6]);
    if (open > 0 && close > 0) return close / open - 1;
  } catch { /* feed down: planner uses the cautious 0.85 scale */ }
  return null;
}

async function main() {
  const base = process.env.PREDICTED_API_URL || "https://api.predicted.gg";
  const key = process.env.CT_API_KEY;
  const commit8 = (process.env.RACE_COMMIT8 || "").toLowerCase();
  if (!key) throw new Error("CT_API_KEY required (never commit it)");
  if (!/^[0-9a-f]{8}$/.test(commit8)) throw new Error("RACE_COMMIT8 must be 8 hex chars");
  const seqStart = Number(process.env.ORDER_SEQ_START || "1");

  const [account, posList, spy] = await Promise.all([
    api(base, key, "/v1/account"),
    api(base, key, "/v1/positions"),
    spyDayChange(),
  ]);
  const equity = Number(account.equity);
  const positions = {};
  for (const p of posList.items ?? []) {
    positions[String(p.symbol)] = { qty: Number(p.qty ?? 0), markPrice: p.mark_price != null ? Number(p.mark_price) : null };
  }
  const orders = planOrders({ equity, positions, spyDayChange: spy });
  console.log(`equity=${equity} spyDay=${spy} planned=${orders.length}`);
  let seq = seqStart;
  for (const o of orders) {
    const body = {
      client_order_id: `mf1.${commit8}.${seq++}`,
      symbol: o.symbol, asset_class: "stock", side: o.side,
      type: "market", time_in_force: "day",
      ...(o.notional ? { notional: o.notional } : { qty: o.qty }),
    };
    const accepted = await api(base, key, "/v1/orders", { method: "POST", body: JSON.stringify(body) });
    console.log(body.client_order_id, o.side, o.symbol, o.notional ?? o.qty, accepted.order?.status ?? "accepted");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
