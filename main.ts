// BTC Ledger entry: momentum trader.
// Reads 15-minute candles quoted in BTC (one JSON line per candle, ETH/SOL/RAY),
// answers one decision per line (buy/sell/hold, pct 20-100).
// Strategy: follow each asset's own trend — buy when its candle closes up and
// we hold none, sell when its candle closes down and we hold some.
// Deterministic: no wall clock, no randomness, no network.

const STEP_MS = 15 * 60_000;
const BUY_PCT = 25;
const SELL_PCT = 100;
const HOLD = { action: 'hold' } as const;

interface AssetView {
  held: boolean;
  pending: { side: 'buy' | 'sell'; t: number } | null;
  lastClose: bigint | null;
}

const views = new Map<string, AssetView>();

async function* stdinLines(): AsyncGenerator<string> {
  let rest = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (typeof asset !== 'string' || !Number.isSafeInteger(t) ||
      typeof open !== 'string' || typeof close !== 'string' ||
      !/^[0-9]{1,20}$/.test(open) || !/^[0-9]{1,20}$/.test(close)) return HOLD;

  let v = views.get(asset);
  if (v === undefined) views.set(asset, (v = { held: false, pending: null, lastClose: null }));

  // A pending order fills at this candle's open only when this is the very next step.
  if (v.pending !== null && t === v.pending.t + STEP_MS) {
    v.held = v.pending.side === 'buy';
  }
  v.pending = null;

  const o = BigInt(open);
  const k = BigInt(close);

// Trend follow: up candle → buy if not held; down candle → sell if held.
// A buy spends floor(E × BUY_PCT / 100) pBTC where E is total holdings;
// the 0.3% fee is applied at fill by the replay. A sell of 100% closes
// the whole position (floor(E × 100 / 100) worth, at least the whole position).
  if (k > o && !v.held) {
    v.pending = { side: 'buy', t };
    v.lastClose = k;
    return { action: 'buy', pct: BUY_PCT };
  }
  if (k < o && v.held) {
    v.pending = { side: 'sell', t };
    v.lastClose = k;
    return { action: 'sell', pct: SELL_PCT };
  }

  v.lastClose = k;
  return HOLD;
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
