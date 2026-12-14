export function dateKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0")).join("-");
}

function validDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(value + "T12:00:00");
  return Number.isFinite(date.getTime()) && dateKey(date) === value ? value : "";
}

function number(value) {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function prepareTrades(trades) {
  return trades.flatMap((trade, order) => {
    const pnl = number(trade.profit);
    if (pnl === null) return [];
    const day = validDay(trade.exitDate) || validDay(trade.tradeDate);
    const time = String(trade.exitTime || trade.entryTime || "");
    return [{ ...trade, pnl, day, time, order }];
  }).sort((a, b) =>
    (a.day || "9999").localeCompare(b.day || "9999") ||
    (a.time || "99").localeCompare(b.time || "99") ||
    String(a.createdAt || "").localeCompare(String(b.createdAt || "")) ||
    a.order - b.order
  );
}

export function summarizeTrades(trades) {
  let pnl = 0;
  let gains = 0;
  let losses = 0;
  let wins = 0;
  let lossCount = 0;
  let breakeven = 0;
  let running = 0;
  let peak = 0;
  let drawdown = 0;
  let rTotal = 0;
  let rCount = 0;
  let fees = 0;
  let best = -Infinity;
  let worst = Infinity;
  const days = new Map();

  for (const trade of trades) {
    const result = trade.pnl;
    pnl += result;
    fees += number(trade.commission) ?? 0;
    best = Math.max(best, result);
    worst = Math.min(worst, result);
    if (trade.direction === "BE" || result === 0) breakeven++;
    else if (result > 0) wins++;
    else lossCount++;

    // Cash metrics include fees on break-even exits.
    if (result > 0) gains += result;
    if (result < 0) losses -= result;
    const r = number(trade.rMultiple);
    const risk = number(trade.riskAmount);
    if (r !== null && (risk === null || risk > 0)) {
      rTotal += r;
      rCount++;
    }

    if (!trade.day) continue;
    running += result;
    peak = Math.max(peak, running);
    drawdown = Math.max(drawdown, peak - running);
    const day = days.get(trade.day) || { day: trade.day, pnl: 0, trades: [] };
    day.pnl += result;
    day.running = running;
    day.trades.push(trade);
    days.set(trade.day, day);
  }

  const count = trades.length;
  return {
    count, pnl, wins, losses: lossCount, breakeven, fees, drawdown, days,
    best: count ? best : null,
    worst: count ? worst : null,
    winRate: wins + lossCount ? wins / (wins + lossCount) : null,
    profitFactor: losses ? gains / losses : gains ? Infinity : null,
    expectancy: count ? pnl / count : null,
    avgR: rCount ? rTotal / rCount : null,
    rCount,
  };
}

export function groupTrades(trades, keysForTrade) {
  const groups = new Map();
  for (const trade of trades) {
    for (const key of new Set(keysForTrade(trade))) {
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(trade);
    }
  }
  return [...groups].map(([name, entries]) => ({
    name,
    ...summarizeTrades(entries),
  })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
