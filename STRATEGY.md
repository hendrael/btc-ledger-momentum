# BTC Ledger dip buyer

## Strategy

The bot trades ETH, SOL and RAY against BTC on 15-minute candles quoted in BTC.
It buys once on the first down candle (close < open) for any asset, using 20% of
total holdings, then holds to the end. This avoids the whipsaw losses of
trend-following momentum in a choppily declining market.

No fitted parameters, no history past one candle, no wall clock, no randomness, no network.
Every decision is a pure function of the current candle line and per-asset state, so two
runs on the same data produce identical decisions.

Orders fill at the open of the asset's next candle with a 0.3% fee. A buy spends
floor(E × 20 / 100) pBTC where E is total holdings, leaving room for the fee.
The entry needs at least one filled trade to be prize-eligible.

## Score

Final BTC × (1 − worst drawdown), computed from exact integers and floored once at the end.
