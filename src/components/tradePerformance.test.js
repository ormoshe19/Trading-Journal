import { groupTrades, prepareTrades, summarizeTrades } from "./tradePerformance";

test("calculates net metrics in execution order, including fees on break-even exits", () => {
  const trades = prepareTrades([
    { id: 3, tradeDate: "2026-12-12", profit: "-40", rMultiple: -1 },
    { id: 1, tradeDate: "2026-12-10", profit: 100, commission: 5, rMultiple: 2 },
    { id: 2, tradeDate: "2026-12-12", exitTime: "10:00", profit: -5, commission: 5, direction: "BE", riskAmount: 0, rMultiple: 0 },
    { id: 4, tradeDate: "2026-12-13", profit: "" },
  ]);
  expect(trades.map(({ id }) => id)).toEqual([1, 2, 3]);
  const result = summarizeTrades(trades);
  expect(result).toMatchObject({
    count: 3, pnl: 55, wins: 1, losses: 1, breakeven: 1, fees: 10,
    drawdown: 45, winRate: 0.5, avgR: 0.5, rCount: 2,
  });
  expect(result.expectancy).toBeCloseTo(55 / 3);
  expect(result.profitFactor).toBeCloseTo(100 / 45);
  expect(result.days.get("2026-12-12")).toMatchObject({ pnl: -45, running: 55 });
});

test("keeps missing dates out of the curve and deduplicates tags within a trade", () => {
  const trades = prepareTrades([
    { profit: 20, tradeDate: "2026-02-30", mistakes: ["Early Entry", "Early Entry", "FOMO"] },
    { profit: 5, tradeDate: "2026-12-09", exitDate: "2026-12-10", mistakes: ["Early Entry"] },
  ]);
  expect(summarizeTrades(trades).pnl).toBe(25);
  expect([...summarizeTrades(trades).days.keys()]).toEqual(["2026-12-10"]);
  expect(groupTrades(trades, (trade) => trade.mistakes).map(({ name, count }) => [name, count]))
    .toEqual([["Early Entry", 2], ["FOMO", 1]]);
  expect(summarizeTrades([]).profitFactor).toBeNull();
  expect(summarizeTrades(trades).profitFactor).toBe(Infinity);
});
