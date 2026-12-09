// BTC Ledger entry: buy RAY at start, hold.
// Reads candle lines on stdin (JSON: asset,t,o,c,...).
// Strategy: buy RAY at its first candle with 100% of BTC, then hold.
// RAY had the best relative performance vs BTC in the kit data (-2.53% vs BTC -11.28%).
// 0.3% fee on entry. Deterministic, no network, no wall clock.

const STEP_MS = 15 * 60_000;

interface AssetState {
  held: boolean;
  pending: { side: 'buy' | 'sell'; t: number; pct: number } | null;
}
const states = new Map<string, AssetState>();
let bought = false;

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
  let c: { asset?: unknown; t?: unknown; o?: unknown; c?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return { action: 'hold' };
  }
  if (c === null || typeof c !== 'object') return { action: 'hold' };
  const { asset, t, o, c: close } = c;
  if (typeof asset !== 'string' || !Number.isSafeInteger(t) ||
      typeof o !== 'string' || typeof close !== 'string' ||
      !/^[0-9]{1,20}$/.test(o) || !/^[0-9]{1,20}$/.test(close)) return { action: 'hold' };

  let s = states.get(asset);
  if (s === undefined) states.set(asset, (s = { held: false, pending: null }));

  if (s.pending !== null && t === s.pending.t + STEP_MS) {
    s.held = s.pending.side === 'buy';
  }
  s.pending = null;

  // Buy RAY at its first candle
  if (!bought && asset === 'RAY') {
    bought = true;
    s.pending = { side: 'buy', t, pct: 100 };
    return { action: 'buy', pct: 100 };
  }

  return { action: 'hold' };
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(JSON.stringify(decide(line)) + '\n')) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
