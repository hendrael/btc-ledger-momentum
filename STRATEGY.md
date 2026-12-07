# BTC Ledger momentum trader

## Strategy

The bot trades ETH, SOL and RAY against BTC on 15-minute candles quoted in BTC.
It follows each asset's own trend independently:

- On an **up candle** (`close > open`) for an asset we do not hold, it **buys 25%** of total holdings in that asset.
- On a **down candle** (`close < open`) for an asset we hold, it **sells 100%** of that position.
- Otherwise it **holds**.

No fitted parameters, no history past one candle, no wall clock, no randomness, no network.
Every decision is a pure function of the current candle line and per-asset state, so two
runs on the same data produce identical decisions.

Orders fill at the open of the asset's next candle with a 0.3% fee. A buy spends
floor(E × 25 / 100) pBTC where E is total holdings; a sell of 100% closes the whole
position. The entry needs at least one filled trade to be prize-eligible; this strategy
trades whenever a trend change appears.

## Score

Final BTC × (1 − worst drawdown), computed from exact integers and floored once at the end.
