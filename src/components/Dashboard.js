import React, { useMemo, useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { dateKey, groupTrades, prepareTrades, summarizeTrades } from "./tradePerformance";
import "./Performance.css";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const compact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });
const money = (value) => value == null ? "—" : currency.format(value);
const percent = (value) => value == null ? "—" : `${(value * 100).toFixed(1)}%`;
const factor = (value) => value == null ? "—" : value === Infinity ? "∞" : value.toFixed(2);
const rValue = (value) => value == null ? "—" : `${value.toFixed(2)}R`;
const dateOf = (day) => new Date(day + "T12:00:00");
const dayLabel = (day) => shortDate.format(dateOf(day));
const tone = (value) => value > 0 ? "ej-up" : value < 0 ? "ej-down" : "";
const assetOf = (trade) => String(trade.asset || "").trim().toUpperCase() || "Unspecified";
const setupOf = (trade) => String(trade.setupTag || "").trim() || "Unspecified";
const entryHour = (trade) => /^([01]\d|2[0-3]):/.test(trade.entryTime) ? trade.entryTime.slice(0, 2) + ":00" : "Unspecified";
const steps = { "Last 7 days": 7, "Last 30 days": 30, "Last 90 days": 90 };
const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const axis = { fill: "#abb6c5", fontSize: 11 };
const visual = { win: "#79cbb0", loss: "#ed969f", flat: "#829bd2", curve: "#beabf6" };
const tooltip = { background: "#232a34", border: "1px solid #485466", borderRadius: 8, color: "#edf0f5" };

function exampleTrades() {
  return [210, -85, 360, 0, -140, 95, -240, 420, 145, -75, 285, 180].map((profit, index) => {
    const day = new Date();
    day.setDate(day.getDate() - Math.floor((11 - index) / 2));
    return { id: `sample-${index}`, tradeDate: dateKey(day), profit,
      direction: profit === 0 ? "BE" : index % 2 ? "Short" : "Long",
      asset: index % 2 ? "MNQ" : "NQ", setupTag: ["Absorption", "Momentum", "IFVG"][index % 3],
      entryTime: index % 2 ? "16:20" : "16:00" };
  });
}

function TradeVisuals({ stats, trades }) {
  const outcomes = [
    ["Wins", stats.wins, visual.win],
    ["Losses", stats.losses, visual.loss],
    ["Break-even", stats.breakeven, visual.flat],
  ];
  const winAngle = stats.count ? 360 * stats.wins / stats.count : 0;
  const lossAngle = stats.count ? 360 * (stats.wins + stats.losses) / stats.count : 0;
  const ring = stats.count
    ? `conic-gradient(${visual.win} 0deg ${winAngle}deg, ${visual.loss} ${winAngle}deg ${lossAngle}deg, ${visual.flat} ${lossAngle}deg 360deg)`
    : "#30394d";
  const groups = trades.reduce((acc, trade) => {
    if (trade.direction === "BE" || trade.pnl === 0) return acc;
    const side = trade.pnl > 0 ? "win" : "loss";
    acc[side].sum += Math.abs(trade.pnl);
    acc[side].count++;
    return acc;
  }, { win: { sum: 0, count: 0 }, loss: { sum: 0, count: 0 } });
  const averages = Object.values(groups).map(({ sum, count }) => count ? sum / count : null);
  const scale = Math.max(1, ...averages.map((value) => value ?? 0));
  return (
    <div className="ej-split">
      <section className="ej-box">
        <h2>Trade outcomes</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 18, alignItems: "center", marginTop: 12 }}>
          <div aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 108, height: 108, borderRadius: "50%", background: ring }}>
            <div style={{ display: "grid", placeItems: "center", width: 82, height: 82, borderRadius: "50%", background: "var(--surface)", fontWeight: 700 }}>{percent(stats.winRate)}</div>
          </div>
          <div>
            <small>Win rate: {percent(stats.winRate)}</small>
            {outcomes.map(([name, count, color]) => <div key={name} style={{ fontSize: 13, marginTop: 5 }}>
              <span aria-hidden="true" style={{ color }}>● </span>{name}: <strong>{count}</strong>
            </div>)}
          </div>
        </div>
        <small>Win rate excludes break-even trades. The ring includes them.</small>
      </section>
      <section className="ej-box">
        <h2>Average win vs. average loss</h2>
        {["Average win", "Average loss"].map((label, index) => (
          <div key={label} style={{ marginTop: 14 }}>
            <div className="ej-panel-head"><small>{label}</small><strong style={{ color: index ? visual.loss : visual.win }}>{money(index && averages[index] !== null ? -averages[index] : averages[index])}</strong></div>
            <div aria-hidden="true" style={{ marginTop: 6, height: 7, borderRadius: 10, background: "#30394d", overflow: "hidden" }}>
              <div style={{ width: `${(averages[index] ?? 0) / scale * 100}%`, height: "100%", borderRadius: 10, background: index ? visual.loss : visual.win }} />
            </div>
          </div>
        ))}
        <small>Net values after fees, excluding break-even exits.</small>
      </section>
    </div>
  );
}

function Metric({ name, value, detail, className }) {
  return (
    <div className="ej-box">
      <dt>{name}</dt>
      <dd className={className}>{value}</dd>
      {detail && <small>{detail}</small>}
    </div>
  );
}

function PerformanceChart({ data, bars, title, onSelect }) {
  const Chart = bars ? BarChart : AreaChart;
  const field = bars ? "pnl" : "balance";
  return (
    <section className="ej-box">
      <h2>{title}</h2>
      {data.length === 0 ? <div style={{ minHeight: bars ? 115 : 92, display: "grid", placeItems: "center", marginTop: 12, borderRadius: 8, border: "1px dashed var(--line)", color: "var(--muted)", textAlign: "center", padding: 8 }}><small>No dated trades in this view.</small></div> : (
        <div className="ej-chart">
          <ResponsiveContainer>
            <Chart data={data} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#343c48" strokeDasharray="3 5" />
              <XAxis dataKey="day" tickFormatter={dayLabel} tick={axis} tickLine={false} axisLine={false} minTickGap={22} />
              <YAxis tickFormatter={(value) => compact.format(value)} tick={axis} tickLine={false} axisLine={false} width={65} domain={bars ? ["auto", "auto"] : ["dataMin", "dataMax"]} />
              <Tooltip contentStyle={tooltip} labelStyle={{ color: "#edf0f5" }} labelFormatter={dayLabel} formatter={(value) => [money(value), title]} />
              {bars ? (
                <>
                  <ReferenceLine y={0} stroke="#647084" />
                  <Bar dataKey={field} maxBarSize={22} radius={[3, 3, 3, 3]} isAnimationActive={false} onClick={(bar) => { if (bar?.payload?.day) onSelect(bar.payload.day); }} cursor="pointer">
                    {data.map((day) => <Cell key={day.day} fill={day.pnl < 0 ? visual.loss : day.pnl > 0 ? visual.win : visual.flat} />)}
                  </Bar>
                </>
              ) : (
                <>
                  <defs><linearGradient id="ejBalanceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={visual.curve} stopOpacity={0.38} />
                    <stop offset="100%" stopColor={visual.curve} stopOpacity={0.03} />
                  </linearGradient></defs>
                  <Area dataKey={field} type="monotone" stroke={visual.curve} strokeWidth={2} fill="url(#ejBalanceFill)" isAnimationActive={false} dot={data.length === 1} />
                </>
              )}
            </Chart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function TradingCalendar({ days, month, onMonthChange, selectedDay, onSelect }) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const offset = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const length = new Date(year, monthIndex + 1, 0).getDate();
  const maxPnl = Math.max(1, ...Array.from(days.values(), ({ pnl }) => Math.abs(pnl)));
  return (
    <section className="ej-box">
      <div className="ej-panel-head">
        <h2>Trading calendar</h2>
        <div className="ej-controls">
          <button type="button" aria-label="Previous month" onClick={() => onMonthChange(new Date(year, monthIndex - 1, 1))}>‹</button>
          <span style={{ alignSelf: "center" }}>{monthLabel.format(month)}</span>
          <button type="button" aria-label="Next month" onClick={() => onMonthChange(new Date(year, monthIndex + 1, 1))}>›</button>
        </div>
      </div>
      <div className="ej-calendar">
        {weekDays.map((day) => <small key={day}>{day}</small>)}
        {Array.from({ length: offset }, (_, index) => <span key={`blank-${index}`} />)}
        {Array.from({ length }, (_, index) => {
          const day = dateKey(new Date(year, monthIndex, index + 1));
          const entry = days.get(day);
          if (!entry) return <span className="ej-date" key={day}>{index + 1}</span>;
          const opacity = 0.08 + 0.27 * Math.abs(entry.pnl) / maxPnl;
          const color = entry.pnl < 0 ? "237,150,159" : entry.pnl > 0 ? "121,203,176" : "130,155,210";
          return (
            <button className="ej-date" type="button" key={day} aria-pressed={selectedDay === day}
              aria-label={`${dayLabel(day)}, ${money(entry.pnl)}, ${entry.trades.length} trades`}
              style={{ background: `rgba(${color},${entry.pnl ? opacity : 0.23})` }}
              onClick={() => onSelect(day)}>
              {index + 1}
              <span className={tone(entry.pnl)}>{compact.format(entry.pnl)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function TradeDay({ day, entry }) {
  return (
    <section className="ej-box">
      <div className="ej-panel-head">
        <h2>{entry ? `Trades · ${dayLabel(day)}` : "Trades by day"}</h2>
        {entry && <strong className={tone(entry.pnl)}>{money(entry.pnl)}</strong>}
      </div>
      {!entry && <p className="ej-empty">Select a trading day to view its trades.</p>}
      {entry?.trades.map((trade) => (
        <details className="ej-trade" key={trade.id ?? trade.order}>
          <summary>
            {assetOf(trade)} · {trade.direction || "—"} · {setupOf(trade)}{" · "}
            <strong className={tone(trade.pnl)}>{money(trade.pnl)}</strong>
          </summary>
          <p className="ej-notes">Entry {trade.entryPrice ?? "—"} · Exit {trade.exitPrice ?? "—"} · {trade.entryTime || "Time not logged"}</p>
          {trade.notes && <p className="ej-notes" dir="auto">{trade.notes}</p>}
          {Array.isArray(trade.images) && <div className="ej-images">
            {trade.images.filter((url) => typeof url === "string" && /^https?:\/\//i.test(url)).map((url, index) => (
              <a key={index} href={url} target="_blank" rel="noreferrer">
                <img src={url} loading="lazy" alt={`Trade screenshot ${index + 1}`} />
              </a>
            ))}
          </div>}
        </details>
      ))}
    </section>
  );
}

function Breakdown({ trades, setup }) {
  const [groupBy, setGroupBy] = useState("Setup");
  const groups = useMemo(() => groupTrades(trades, (trade) => {
    if (groupBy === "Instrument") return [assetOf(trade)];
    if (groupBy === "Entry hour") return [entryHour(trade)];
    if (groupBy === "Mistake") return Array.isArray(trade.mistakes) ? trade.mistakes.filter(Boolean).map(String) : [];
    if (groupBy === "Direction") return [trade.direction || "Unspecified"];
    return [setupOf(trade)];
  }), [trades, groupBy]);
  const compareTags = groupBy === "Mistake" && Boolean(setup);
  return (
    <section className="ej-box">
      <div className="ej-panel-head">
        <h2>Performance breakdown</h2>
        <label>Group by
          <select value={groupBy} onChange={(event) => setGroupBy(event.target.value)}>
            {["Setup", "Instrument", "Entry hour", "Mistake", "Direction"].map((key) => <option key={key}>{key}</option>)}
          </select>
        </label>
      </div>
      {groupBy === "Entry hour" && <small>Hours use the time as entered in the journal.</small>}
      {groupBy === "Mistake" && <small>
        A trade with multiple tags appears in each relevant group.
        {compareTags ? " Comparison uses recorded tags for the selected setup." : " Choose a setup to compare trades with and without each tag."}
      </small>}
      {groups.length ? <div className="ej-table">
        <table>
          <thead><tr>{[groupBy, "Trades", "Net P&L", "Win rate", "Profit factor", "Expectancy", "Average R", ...(compareTags ? ["Without tag · Avg R"] : [])].map((heading) => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
          <tbody>
            {groups.map((row) => {
              const comparison = compareTags ? summarizeTrades(trades.filter((trade) =>
                Array.isArray(trade.mistakes) && !trade.mistakes.includes(row.name)
              )) : null;
              return <tr key={row.name}>
              <th scope="row">{row.name}</th><td>{row.count}</td>
              <td className={tone(row.pnl)}>{money(row.pnl)}</td><td>{percent(row.winRate)}</td>
              <td>{factor(row.profitFactor)}</td><td>{money(row.expectancy)}</td>
              <td>{rValue(row.avgR)}{row.avgR !== null && row.rCount < row.count && <small> ({row.rCount}/{row.count})</small>}</td>
              {comparison && <td>{rValue(comparison.avgR)} <small>({comparison.count} trades)</small></td>}
            </tr>;
            })}
          </tbody>
        </table>
      </div> : <p className="ej-empty">No trades in this breakdown.</p>}
    </section>
  );
}

export default function Dashboard({ trades, startingBalance, setJournals, activeJournal, onLogTrade, analytics = false }) {
  const [period, setPeriod] = useState("All time");
  const [asset, setAsset] = useState("");
  const [setup, setSetup] = useState("");
  const [selectedDay, setSelectedDay] = useState("");
  const [calendarMonth, setCalendarMonth] = useState(null);
  const [showSample, setShowSample] = useState(false);
  const journalRecords = useMemo(() => prepareTrades(trades), [trades]);
  const samples = useMemo(() => prepareTrades(exampleTrades()), []);
  const records = showSample ? samples : journalRecords;
  const assets = useMemo(() => [...new Set(records.map(assetOf))].sort(), [records]);
  const setups = useMemo(() => [...new Set(records.map(setupOf))].sort(), [records]);
  const today = dateKey(new Date());
  const firstDay = dateOf(today);
  firstDay.setDate(firstDay.getDate() - ((steps[period] || 1) - 1));
  const start = period === "All time" ? "" : dateKey(firstDay);
  const filtered = useMemo(() => records.filter((trade) =>
    (!asset || assetOf(trade) === asset) && (!setup || setupOf(trade) === setup) &&
    (!start || (trade.day && trade.day >= start && trade.day <= today))
  ), [records, asset, setup, start, today]);
  const stats = useMemo(() => summarizeTrades(filtered), [filtered]);
  const opening = showSample ? 50000 : Number(startingBalance) || 0;
  const isAccountSeries = !asset && !setup;
  const base = isAccountSeries ? opening + records.reduce((sum, trade) =>
    start && trade.day && trade.day < start ? sum + trade.pnl : sum, 0) : 0;
  const series = Array.from(stats.days.values(), (day) => ({ ...day, balance: base + day.running }));
  const activeDay = stats.days.has(selectedDay) ? selectedDay : series.at(-1)?.day;
  const displayMonth = calendarMonth || (activeDay ? dateOf(activeDay) : dateOf(today));
  const journalEquity = opening + records.reduce((sum, trade) => sum + trade.pnl, 0);
  const undated = filtered.filter((trade) => !trade.day).length;

  function selectDay(day) {
    setSelectedDay(day);
    setCalendarMonth(dateOf(day));
  }

  function changeFilter(setValue, value) {
    setValue(value);
    setSelectedDay("");
    setCalendarMonth(null);
  }

  function toggleSample() {
    setShowSample((previous) => !previous);
    setAsset("");
    setSetup("");
    setPeriod("All time");
    setSelectedDay("");
    setCalendarMonth(null);
  }

  return (
    <div className="ej-performance">
      <header className="ej-head">
        <h1>{analytics ? "Analytics" : "Dashboard"}</h1>
        <div className="ej-controls">
          <label>Period<select value={period} onChange={(event) => changeFilter(setPeriod, event.target.value)}>
            {["All time", ...Object.keys(steps)].map((option) => <option key={option}>{option}</option>)}
          </select></label>
          <label>Instrument<select value={asset} onChange={(event) => changeFilter(setAsset, event.target.value)}>
            <option value="">All instruments</option>{assets.map((option) => <option key={option}>{option}</option>)}
          </select></label>
          <label>Setup<select value={setup} onChange={(event) => changeFilter(setSetup, event.target.value)}>
            <option value="">All setups</option>{setups.map((option) => <option key={option}>{option}</option>)}
          </select></label>
        </div>
      </header>
      {!journalRecords.length || showSample ? (
        <div className="ej-panel-head">
          {showSample && <strong style={{ color: "var(--accent)" }} role="status">Sample data · not your journal</strong>}
          <button type="button" aria-pressed={showSample} onClick={toggleSample}>{showSample ? "Back to my journal" : "Show sample charts"}</button>
        </div>
      ) : null}
      <section className="ej-overview" aria-label="Performance overview">
        <div className="ej-overview-number">
          <small>{stats.count ? "Net P&L" : "Journal equity"}</small>
          <strong className={stats.count ? tone(stats.pnl) : ""}>{money(stats.count ? stats.pnl : journalEquity)}</strong>
          {stats.count ? <span>{stats.count} closed trades</span> : <p>{records.length ? "No trades match these filters." : "Your first logged trade starts the performance history."}</p>}
          {onLogTrade && !showSample && !records.length && <button type="button" className="ej-log" onClick={onLogTrade}>Log a trade <span aria-hidden="true">↗</span></button>}
        </div>
        <PerformanceChart data={series} title={isAccountSeries ? "End-of-day equity" : "Cumulative net P&L"} />
      </section>
      <dl className={stats.count ? "ej-metrics" : "ej-metrics ej-metrics-empty"}>
        {stats.count === 0 && <Metric name="Net P&L" value={money(null)} detail="0 closed trades" />}
        <Metric name="Win rate" value={percent(stats.winRate)} detail={`${stats.wins} W / ${stats.losses} L / ${stats.breakeven} BE`} />
        <Metric name="Profit factor" value={factor(stats.profitFactor)} detail="Net winners / net losers" />
        <Metric name="Expectancy" value={money(stats.expectancy)} className={tone(stats.expectancy)} detail="Net P&L per trade" />
        <Metric name="Max drawdown" value={money(series.length ? stats.drawdown : null)} detail="Peak to trough · dated trades" />
      </dl>
      <TradeVisuals stats={stats} trades={filtered} />
      <PerformanceChart data={series} title="Daily net P&L" bars onSelect={selectDay} />
      {undated > 0 && <small>{undated} undated trades count toward cash totals. Dated charts use trades with a recorded date.</small>}
      {analytics && stats.count > 0 && <Breakdown trades={filtered} setup={setup} />}
      <div className="ej-split">
        <TradingCalendar days={stats.days} month={displayMonth} onMonthChange={setCalendarMonth} selectedDay={activeDay} onSelect={selectDay} />
        {series.length > 0 && <TradeDay day={activeDay} entry={stats.days.get(activeDay)} />}
      </div>
      {!analytics && stats.count > 0 && <Breakdown trades={filtered} setup={setup} />}
      <div className="ej-box ej-account">
        {setJournals && !showSample && <label>Starting balance
          <input type="number" step="any" value={startingBalance}
            onChange={(event) => {
              const balance = event.target.valueAsNumber;
              setJournals((previous) => previous.map((journal) => journal.id === activeJournal
                ? { ...journal, startingBalance: Number.isFinite(balance) ? balance : 0 }
                : journal));
            }}
          />
        </label>}
        <small>Journal equity <strong>{money(journalEquity)}</strong></small>
        <small>Fees <strong>{money(stats.fees)}</strong></small>
        <small>Average R <strong>{rValue(stats.avgR)}</strong> ({stats.rCount} with R)</small>
        <small>Best trade <strong>{money(stats.best)}</strong></small>
        <small>Worst trade <strong>{money(stats.worst)}</strong></small>
      </div>
    </div>
  );
}
