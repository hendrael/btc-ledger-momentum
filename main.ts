// BTC Ledger entry: dip buyer.
// Reads 15-minute candles quoted in BTC (one JSON line per candle, ETH/SOL/RAY),
// answers one decision per line (buy/sell/hold, pct 20-100).
// Strategy: buy once on the first down candle (close < open) for any asset,
// using 20% of holdings, then hold to the end. Avoids the whipsaw losses of
// trend-following momentum in a choppily declining market.
// Deterministic: no wall clock, no randomness, no network.

const STEP_MS = 15 * 60_000;
const BUY_PCT = 20;   // leave room for the 0.3% fill fee
const HOLD = { action: 'hold' } as const;

interface AssetView {
  held: boolean;
  pending: { side: 'buy'; t: number } | null;
}

const views = new Map<string, AssetView>();
let bought = false;  // only one buy, ever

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
  if (v === undefined) views.set(asset, (v = { held: false, pending: null }));

  // A pending order fills at this candle's open only when this is the very next step.
  if (v.pending !== null && t === v.pending.t + STEP_MS) {
    v.held = v.pending.side === 'buy';
  }
  v.pending = null;

  const o = BigInt(open);
  const k = BigInt(close);

// Buy once on the first down candle, then hold to the end.
  if (!bought && !v.held && k < o) {
    bought = true;
    v.pending = { side: 'buy', t };
    return { action: 'buy', pct: BUY_PCT };
  }

  return HOLD;
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
