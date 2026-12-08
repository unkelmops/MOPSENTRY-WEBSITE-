import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, BellRing, CalendarClock,
  Newspaper, RefreshCw, ShieldAlert, ChevronDown, LockKeyhole,
} from "lucide-react";
import { tradingAccountQuery } from "@/lib/trading-account";
import { apiRequest } from "@/lib/mopsentry-api";
import {
  buildFundamentalOutlook,
  classifyEvent,
  fetchUsdEconomicCalendar,
  getSeriesKey,
  parseEconomicValue,
  type HistoricalEvent,
  type UsdDirection,
  getEventInsight,
} from "@/lib/fundamental-news";

export const Route = createFileRoute("/_authenticated/signals")({
  head: () => ({
    meta: [
      { title: "Signals — MOPSENTRY EA" },
      { name: "description", content: "Simple explanations of important USD economic events." },
    ],
  }),
  component: Signals,
});

type LiveTrade = { ticket?: number; symbol: string; side: string; lots: number; open_price: number; current_price?: number; profit?: number; sl?: number; tp?: number };
type PendingOrder = { ticket: number; symbol: string; type: string; volume: number; entry_price: number; sl?: number; tp?: number; expiration?: string };

function formatSast(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time not confirmed";
  return new Intl.DateTimeFormat("en-ZA", {
    timeZone: "Africa/Johannesburg", day: "numeric", month: "short",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(date) + " SAST";
}

function directionLabel(direction: UsdDirection) {
  if (direction === "bullish") return "USD may strengthen";
  if (direction === "bearish") return "USD may weaken";
  if (direction === "neutral") return "No clear direction";
  return "Not enough data";
}

function directionStyle(direction: UsdDirection) {
  if (direction === "bullish") return "bg-emerald-500/10 text-emerald-500";
  if (direction === "bearish") return "bg-destructive/10 text-destructive";
  return "bg-muted text-muted-foreground";
}

function goldMeaning(direction: UsdDirection) {
  if (direction === "bullish") return "Gold may face downward pressure if the market reacts this way.";
  if (direction === "bearish") return "Gold may get support if the market reacts this way.";
  if (direction === "neutral") return "This event alone gives no clear direction for Gold.";
  return "There is not enough information to suggest a Gold direction.";
}

function SignalSummary({ direction }: { direction: UsdDirection }) {
  const tone = direction === "bullish" ? "border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-300"
    : direction === "bearish" ? "border-rose-400/30 bg-rose-400/[0.08] text-rose-300"
    : "border-border bg-muted/40 text-muted-foreground";
  return (
    <div className={`mt-3 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${tone}`}>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] opacity-75">Pre-event outlook</p>
        <p className="mt-1 text-sm font-semibold tracking-tight">{directionLabel(direction)}</p>
      </div>
      <span className="shrink-0 rounded-lg border border-current/20 px-2.5 py-1 text-[10px] font-semibold">Forecast vs previous</span>
    </div>
  );
}

function getForexSignalRows(direction: UsdDirection) {
  if (direction === "unavailable" || direction === "neutral") return [];
  const usdStrong = direction === "bullish";
  return [
    { symbol: "USD/CHF", action: usdStrong ? "BUY" : "SELL", reason: "USD is the base currency." },
    { symbol: "EUR/USD", action: usdStrong ? "SELL" : "BUY", reason: "USD is the quote currency." },
    { symbol: "GBP/USD", action: usdStrong ? "SELL" : "BUY", reason: "USD is the quote currency." },
    { symbol: "USD/JPY", action: usdStrong ? "BUY" : "SELL", reason: "USD is the base currency." },
    { symbol: "AUD/USD", action: usdStrong ? "SELL" : "BUY", reason: "USD is the quote currency." },
    { symbol: "XAUUSD", action: usdStrong ? "SELL" : "BUY", reason: "Gold often moves inversely to USD." },
  ] as const;
}

function PremiumForexSignal({ direction }: { direction: UsdDirection }) {
  const rows = getForexSignalRows(direction);
  if (!rows.length) {
    return (
      <div className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300">Premium signal</p>
        <p className="mt-1 text-sm font-semibold text-foreground">WAIT · NO CLEAR DIRECTION</p>
        <p className="mt-1 text-[11px] text-muted-foreground">Previous and forecast figures do not provide a reliable directional signal for this release.</p>
      </div>
    );
  }
  return (
    <div className="mt-3 rounded-xl border border-cyan-400/25 bg-gradient-to-br from-[#0c1723] via-[#080d14] to-[#05070b] p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-300">Premium · Pre-event trade signals</p>
          <p className="mt-1 text-[11px] text-slate-400">Based on the forecast compared with the previous figure</p>
        </div>
        <span className="rounded-md bg-cyan-300/10 px-2 py-1 text-[9px] font-bold text-cyan-200">USD {direction === "bullish" ? "BULLISH" : "BEARISH"}</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {rows.map((row) => (
          <div key={row.symbol} className="rounded-lg border border-white/10 bg-white/[0.035] p-2.5">
            <p className="text-xs font-bold text-slate-100">{row.symbol}</p>
            <p className={`mt-1 text-sm font-black ${row.action === "BUY" ? "text-emerald-400" : "text-rose-400"}`}>{row.action}</p>
            <p className="mt-0.5 text-[9px] leading-relaxed text-slate-500">{row.reason}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">Directional bias only — confirm with price action before entry. No entry price, stop loss or take profit is generated.</p>
    </div>
  );
}

function getEventGroup(title: string) {
  const value = title.toLowerCase();
  if (/consumer price index|\bcpi\b/.test(value)) return "CPI";
  if (/producer price index|\bppi\b/.test(value)) return "PPI";
  if (/non.?farm payroll|payroll employment|employment change|unemployment rate|average hourly earnings|wage growth/.test(value)) return "NFP";
  if (/adp .*employment|adp national employment|adp employment change/.test(value)) return "ADP";
  if (/fomc|federal funds rate|fed funds|interest rate decision|target rate|monetary policy statement|fed chair.*press conference/.test(value)) return "FOMC";
  if (/gross domestic product|\bgdp\b/.test(value)) return "GDP";
  if (/personal consumption expenditures|\bpce\b/.test(value)) return "PCE Inflation";
  if (/retail sales/.test(value)) return "Retail Sales";
  if (/initial jobless claims|continuing jobless claims|unemployment claims/.test(value)) return "Jobless Claims";
  if (/ism .*pmi|manufacturing index|services index/.test(value)) return "ISM PMI";
  return title;
}

const PRIORITY_NEWS_GROUPS = new Set(["NFP", "CPI", "FOMC", "PPI", "ADP"]);

function isPriorityNews(title: string) {
  return PRIORITY_NEWS_GROUPS.has(getEventGroup(title));
}

function FundamentalEvents() {
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [eventView, setEventView] = useState<"upcoming" | "released">("upcoming");
  const access = useQuery({
    queryKey: ["signals-detailed-access"],
    queryFn: () => apiRequest<{ detailed_access: boolean }>("/api/signals/access"),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  const history = useQuery({
    queryKey: ["fundamental-event-history"],
    queryFn: async (): Promise<{ events: HistoricalEvent[]; fetched_at: string | null }> => {
      return await apiRequest<{ events: HistoricalEvent[]; fetched_at: string | null }>("/functions/v1/mopsentry-fundamental-history", { method: "POST" });
    },
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000,
    refetchIntervalInBackground: false,
  });
  const calendar = useQuery({
    queryKey: ["fundamental-usd-calendar"],
    queryFn: fetchUsdEconomicCalendar,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    retry: 2,
  });

  const events = (calendar.data?.events ?? [])
    .filter((event) => event.currency === "USD" && event.impact === "high" && isPriorityNews(event.title))
    .sort((a, b) => a.ts - b.ts);
  const upcoming = events.filter((event) => event.ts * 1000 > Date.now());
  const archived = history.data?.events ?? [];
  const released = archived
    .filter((item) => item.actual_value?.trim() && item.actual_value !== "—" && new Date(item.event_time).getTime() <= Date.now())
    .map((item) => ({
      id: item.event_id,
      ts: Math.floor(new Date(item.event_time).getTime() / 1000),
      time: item.event_time,
      currency: "USD",
      impact: "high",
      title: item.title,
      previous: item.previous_value || "",
      forecast: item.forecast_value || "",
      actual: item.actual_value,
      status: "released",
      ...(item.period == null ? {} : { period: item.period }),
    }))
    .filter((event) => isPriorityNews(event.title))
    .sort((a, b) => b.ts - a.ts);
  const visibleEvents = eventView === "upcoming" ? upcoming : released;
  const outlook = buildFundamentalOutlook(visibleEvents, archived);
  const monthGroups = Array.from(visibleEvents.reduce((map, event) => {
    const date = new Date(event.ts * 1000);
    const monthKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg", year: "numeric", month: "2-digit" }).format(date).slice(0, 7);
    const list = map.get(monthKey) ?? [];
    list.push(event);
    map.set(monthKey, list);
    return map;
  }, new Map<string, typeof upcoming>()).entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([monthKey, monthEvents]) => ({
    monthKey,
    label: new Intl.DateTimeFormat("en-ZA", { timeZone: "Africa/Johannesburg", month: "long", year: "numeric" }).format(new Date(monthEvents[0]!.ts * 1000)),
    groups: Array.from(monthEvents.reduce((map, event) => {
      const label = getEventGroup(event.title);
      const list = map.get(label) ?? [];
      list.push(event);
      map.set(label, list);
      return map;
    }, new Map<string, typeof upcoming>()).entries()).sort((a, b) => (a[1][0]?.ts ?? 0) - (b[1][0]?.ts ?? 0)),
  }));
  const allGroups = monthGroups.flatMap((month) => month.groups.map(([label, items]) => ({ key: `${month.monthKey}::${label}`, label, items })));
  const activeGroup = allGroups.find((group) => group.key === selectedGroup);
  const activeGroupOutlook = activeGroup ? buildFundamentalOutlook(activeGroup.items, archived) : null;
  const lastUpdated = calendar.dataUpdatedAt
    ? new Intl.DateTimeFormat("en-ZA", { timeZone: "Africa/Johannesburg", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short", hour12: false }).format(calendar.dataUpdatedAt) + " SAST"
    : null;

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><Newspaper className="h-4 w-4 text-primary" />Market news</h2>
          <p className="mt-1 text-xs text-muted-foreground">See what the news could mean for USD and Gold.</p>
        </div>
        <button type="button" onClick={() => void calendar.refetch()} disabled={calendar.isFetching} aria-label="Refresh events" className="rounded-lg border p-2 text-muted-foreground disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${calendar.isFetching ? "animate-spin" : ""}`} />
        </button>
      </div>

      <details className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-muted-foreground">
        <summary className="flex cursor-pointer items-center gap-2 font-semibold text-foreground"><ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />Disclaimer · not financial advice</summary>
        <p className="mt-2">MOPSENTRY event analysis is educational market commentary, not financial advice or a trade recommendation. Bias is estimated from the calendar figures and available history; it is not a prediction or guarantee. Actual results, revisions, liquidity, and price reactions can differ. Always verify the official release and manage your own risk.</p>
      </details>

      <div className="grid grid-cols-2 gap-1 rounded-xl border bg-muted/40 p-1">
        <button type="button" onClick={() => { setEventView("upcoming"); setSelectedGroup(null); }} className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${eventView === "upcoming" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
          Upcoming <span className="ml-1 opacity-70">{upcoming.length}</span>
        </button>
        <button type="button" onClick={() => { setEventView("released"); setSelectedGroup(null); }} className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${eventView === "released" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
          Released <span className="ml-1 opacity-70">{released.length}</span>
        </button>
      </div>

      {calendar.isPending && history.isPending ? (
        <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground"><RefreshCw className="mr-2 inline h-4 w-4 animate-spin" />Loading economic events…</div>
      ) : calendar.isError && (eventView === "upcoming" || history.isError) ? (
        <div className="rounded-xl border border-destructive/30 bg-card p-4">
          <p className="font-medium text-destructive">Events could not load</p>
          <p className="mt-1 text-sm text-muted-foreground">{calendar.error instanceof Error ? calendar.error.message : "The calendar is unavailable."} {eventView === "released" ? "Past releases are also unavailable right now." : ""}</p>
          <button type="button" onClick={() => { void calendar.refetch(); void history.refetch(); }} className="mt-3 rounded-lg border px-3 py-2 text-sm">Try again</button>
        </div>
      ) : (
        <>
          {!selectedGroup ? (
            <>
              <div className="relative overflow-hidden rounded-2xl border border-sky-400/20 bg-gradient-to-br from-[#0c1723] via-[#080d14] to-[#05070b] p-4 shadow-[0_14px_38px_-28px_rgba(14,165,233,.55)]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground">USD outlook</p>
                    <p className="mt-1 font-semibold">{directionLabel(outlook.direction)}</p>
                  </div>
                  <span className={`rounded-md px-2 py-1 text-[10px] font-semibold ${directionStyle(outlook.direction)}`}>{outlook.scoredCount} analysed</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{goldMeaning(outlook.direction)}</p>
              </div>
              {access.data?.detailed_access && eventView === "upcoming" ? (
                <div className="rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-[#0c1723] via-[#080d14] to-[#05070b] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-300">Premium signal · Gold</p>
                      <p className="mt-1 text-lg font-black tracking-tight">
                        {outlook.direction === "bearish" ? "GOLD — BUY BIAS" : outlook.direction === "bullish" ? "GOLD — SELL BIAS" : "GOLD — WAIT"}
                      </p>
                    </div>
                    <span className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${outlook.direction === "bearish" ? "bg-emerald-500/15 text-emerald-300" : outlook.direction === "bullish" ? "bg-rose-500/15 text-rose-300" : "bg-white/10 text-slate-300"}`}>
                      {outlook.direction === "bearish" ? "BUY" : outlook.direction === "bullish" ? "SELL" : "NO CLEAR BIAS"}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {outlook.direction === "bearish"
                      ? `The combined forecast-versus-previous readings across ${outlook.scoredCount} upcoming high-impact USD releases currently lean towards USD weakness. A weaker USD can support Gold, so the fundamental bias is BUY.`
                      : outlook.direction === "bullish"
                        ? `The combined forecast-versus-previous readings across ${outlook.scoredCount} upcoming high-impact USD releases currently lean towards USD strength. A stronger USD can pressure Gold, so the fundamental bias is SELL.`
                        : "The available upcoming USD data does not produce a clear combined direction. No Gold trade direction is being issued until the fundamental picture is clearer."}
                  </p>
                  <p className="mt-2 text-[10px] text-slate-500">Fundamental bias only · no entry price, stop loss, take profit or automatic execution.</p>
                </div>
              ) : null}
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">{eventView === "upcoming" ? "Upcoming news" : "Past news"}</h3>
                <span className="text-xs text-muted-foreground">Choose a month</span>
              </div>
              {monthGroups.length === 0 ? (
                <div className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">{eventView === "upcoming" ? "No upcoming high-impact USD events were returned." : "No released events with recorded actual figures are available yet. Past releases will stay here once collected."}</div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {monthGroups.map((month) => (
                    <details key={month.monthKey} className="overflow-hidden rounded-2xl border border-white/10 bg-[#080b10] shadow-[0_8px_26px_-22px_rgba(14,165,233,.4)]">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold">
                        <span>{month.label}</span>
                        <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">{month.groups.length} event groups · {month.groups.reduce((sum, [, items]) => sum + items.length, 0)} releases <ChevronDown className="h-4 w-4" /></span>
                      </summary>
                      <div className="grid grid-cols-1 gap-2 border-t border-white/10 p-3 sm:grid-cols-2">
                        {month.groups.map(([label, items]) => {
                          const next = items[0];
                          const groupOutlook = buildFundamentalOutlook(items, archived);
                          const direction = groupOutlook.direction;
                          const key = `${month.monthKey}::${label}`;
                          return (
                            <button key={key} type="button" onClick={() => setSelectedGroup(key)} className="w-full rounded-xl border border-white/[0.08] bg-[#0c1119] px-3 py-3 text-left transition-all hover:border-sky-400/40 hover:bg-[#101a27] hover:shadow-[0_0_20px_rgba(14,165,233,.08)] active:scale-[0.99]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold">{label}</span>
                                <span className={`rounded-md px-2 py-1 text-[10px] font-semibold ${directionStyle(direction)}`}>{direction === "unavailable" ? "Not enough data" : direction === "neutral" ? "Mixed · no clear bias" : directionLabel(direction)}</span>
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">{items.length === 1 ? items[0]?.title : `${items.length} related figures combined`}</p>
                              <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                                <span>{next ? formatSast(next.time) : ""}</span>
                                <span className="inline-flex items-center gap-1 text-primary">See impact <ChevronDown className="h-3.5 w-3.5 -rotate-90" /></span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </details>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                <span>Source: ShowMyTrades economic calendar</span>
                <span>{lastUpdated ? `Updated ${lastUpdated}` : "Update time unavailable"}</span>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <button type="button" onClick={() => setSelectedGroup(null)} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium">
                <ArrowDownRight className="h-4 w-4 rotate-45" />All event groups
              </button>
              <div>
                <h3 className="text-xl font-semibold">{activeGroup?.label ?? selectedGroup?.split("::").at(-1)}</h3>
                <p className="text-xs text-muted-foreground">{activeGroup?.items.length ?? 0} related figures · times shown in SAST</p>
              </div>
              {activeGroupOutlook && activeGroup && (
                <SignalSummary direction={activeGroupOutlook.direction} />
              )}
              {activeGroup?.items.map((event) => {
                const seriesKey = getSeriesKey(event.id);
                const past = seriesKey ? archived.filter((item) => item.series_key === seriesKey && item.actual_value && new Date(item.event_time).getTime() < event.ts * 1000).slice(0, 4) : [];
                return (
                  <article key={event.id ?? `${event.ts}-${event.title}`} className="rounded-xl border bg-card p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">HIGH IMPACT</span>
                      {eventView === "released" ? <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-500">RELEASED</span> : null}
                      {event.status === "tentative" && <span className="text-[10px] text-amber-500">Time not final</span>}
                    </div>
                    <h4 className="mt-2 font-semibold leading-snug">{event.title}</h4>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarClock className="h-3.5 w-3.5" />{formatSast(event.time)}</p>
                    
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="min-w-0 rounded-xl border border-sky-400/20 bg-sky-400/[0.06] p-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sky-300/80">Previous</p>
                        <p className="mt-2 font-mono text-xl font-bold leading-none tracking-tight text-foreground tabular-nums">{event.previous || "—"}</p>
                      </div>
                      <div className="min-w-0 rounded-xl border border-violet-400/25 bg-violet-400/[0.07] p-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-violet-300/90">Forecast</p>
                        <p className="mt-2 font-mono text-xl font-bold leading-none tracking-tight text-foreground tabular-nums">{event.forecast || "—"}</p>
                      </div>
                    </div>
                    {event.actual && event.actual.trim() && event.actual !== "—" ? (
                      <p className="mt-2 text-[11px] text-muted-foreground">Released actual: <span className="font-mono font-semibold text-foreground">{event.actual}</span> · shown for reference only</p>
                    ) : null}

                    {(() => {
                      const insight = getEventInsight(event.title, event.actual, event.forecast);
                      return access.data?.detailed_access ? (
                        <div className="mt-3 space-y-2 border-t pt-3">
                          <p className="text-xs font-semibold text-primary">{insight.surprise}</p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div className="rounded-lg bg-muted/50 p-2.5"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">What it measures</p><p className="mt-1 text-xs leading-relaxed">{insight.tracks}</p></div>
                            <div className="rounded-lg bg-muted/50 p-2.5"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">What can move it</p><p className="mt-1 text-xs leading-relaxed">{insight.drivers}</p></div>
                          </div>
                          {eventView === "upcoming" ? <PremiumForexSignal direction={classifyEvent(event, archived).direction} /> : null}
                        </div>
                      ) : (
                        <div className="mt-3 flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/[0.04] p-3">
                          <LockKeyhole className="h-4 w-4 shrink-0 text-primary" />
                          <div className="min-w-0"><p className="text-xs font-semibold">{access.isError ? "Access check unavailable" : access.isPending ? "Checking access…" : "Detailed analysis is locked"}</p><p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{access.isError ? "Premium access could not be verified right now. Please try again shortly." : access.isPending ? "Checking your MOPSENTRY access." : "Event details and figures remain free. Unlock the full market explanation with an eligible MOPSENTRY access plan."}</p></div>
                        </div>
                      );
                    })()}
                    <div className="mt-3 border-t pt-3">
                      <p className="text-[11px] font-semibold text-muted-foreground">Previous releases</p>
                      {past.length ? past.map((item) => (
                        <div key={item.event_id} className="mt-1 flex justify-between gap-2 text-xs">
                          <span className="text-muted-foreground">{item.period || formatSast(item.event_time)}</span>
                          <span className="font-mono">Actual {item.actual_value}</span>
                        </div>
                      )) : <p className="mt-1 text-xs text-muted-foreground">{history.isError ? "Past results are unavailable." : "Earlier results will show here when available."}</p>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
function Signals() {
  const [activeTab, setActiveTab] = useState<"news" | "trades" | "orders">("news");
  const { data: ta } = useQuery(tradingAccountQuery);
  const live = (Array.isArray(ta?.open_trades) ? ta!.open_trades : []) as unknown as LiveTrade[];
  const orders = (Array.isArray(ta?.pending_orders) ? ta!.pending_orders : []) as unknown as PendingOrder[];

  const tabs = [
    { id: "news" as const, label: "News", count: undefined },
    { id: "trades" as const, label: "Open trades", count: live.length },
    { id: "orders" as const, label: "Pending", count: orders.length },
  ];

  return (
    <div className="relative mx-auto max-w-6xl space-y-5 pb-6 font-sans" style={{ fontFamily: "Avenir Next, Inter, ui-sans-serif, system-ui, sans-serif" }}>
      <div className="pointer-events-none absolute -top-20 left-1/3 h-64 w-64 rounded-full bg-cyan-500/10 blur-[100px]" />
      <div className="pointer-events-none absolute right-0 top-72 h-72 w-72 rounded-full bg-violet-500/[0.07] blur-[110px]" />

      <header className="flex items-end justify-between gap-3">
        <div><h1 className="text-2xl font-black tracking-tight">Signals<span className="text-cyan-300">.</span></h1><p className="mt-1 text-xs text-muted-foreground">Key events, context and market reaction.</p></div>
        <span className="rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold text-muted-foreground">USD · HIGH IMPACT</span>
      </header>

      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-sky-300/20 bg-gradient-to-r from-sky-500/[0.07] via-card to-violet-500/[0.06] p-1.5 shadow-[0_10px_32px_-24px_rgba(34,211,238,.55)]">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`rounded-xl px-2 py-2.5 text-xs font-bold transition-all ${activeTab === tab.id ? "border border-cyan-300/35 bg-cyan-300/10 text-cyan-100 shadow-[0_0_22px_-10px_rgba(34,211,238,.75)]" : "border border-transparent text-muted-foreground hover:border-white/10 hover:bg-white/[0.035] hover:text-foreground"}`}>
            {tab.label}{tab.count !== undefined && <span className="ml-1 opacity-70">{tab.count}</span>}
          </button>
        ))}
      </div>

      {activeTab === "news" && <FundamentalEvents />}

      {activeTab === "trades" && (
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#05070b] text-slate-100 shadow-[0_0_28px_rgba(14,165,233,0.08)]">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#0b111a] to-[#07090d] px-4 py-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-sky-400">MOPSENTRY · TRADE TERMINAL</p>
              <h2 className="mt-1 text-lg font-black tracking-tight">Trade</h2>
              <p className="text-[10px] text-slate-400">Your open positions</p>
            </div>
            <span className="rounded-lg border border-sky-700/70 bg-sky-950/70 px-3 py-2 text-[10px] font-black text-sky-300">{live.length} OPEN</span>
          </div>

          <div className="grid grid-cols-2 gap-px bg-white/10">
            <div className="bg-[#080b10] p-3">
              <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Balance</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-white">{ta?.balance == null ? "—" : new Intl.NumberFormat("en-ZA", { style: "currency", currency: ta.account_currency || "ZAR", maximumFractionDigits: 2 }).format(Number(ta.balance))}</p>
            </div>
            <div className="bg-[#0a1b2b] p-3">
              <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Equity</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-white">{ta?.equity == null ? "—" : new Intl.NumberFormat("en-ZA", { style: "currency", currency: ta.account_currency || "ZAR", maximumFractionDigits: 2 }).format(Number(ta.equity))}</p>
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-white/10 bg-[#090d13] px-4 py-2.5">
            <span className="text-xs font-semibold text-slate-300">Open profit / loss</span>
            <span className={`font-mono text-sm font-black tabular-nums ${live.some(t => typeof t.profit === "number") ? (live.reduce((sum, t) => sum + (typeof t.profit === "number" ? t.profit : 0), 0) >= 0 ? "text-emerald-400" : "text-rose-400") : "text-slate-400"}`}>
              {live.some(t => typeof t.profit === "number") ? new Intl.NumberFormat("en-ZA", { style: "currency", currency: ta?.account_currency || "ZAR", maximumFractionDigits: 2 }).format(live.reduce((sum, t) => sum + (typeof t.profit === "number" ? t.profit : 0), 0)) : "—"}
            </span>
          </div>

          <div className="grid grid-cols-[1.15fr_.65fr_.9fr_.9fr] gap-2 border-b border-sky-900/70 bg-[#0c121b] px-3 py-2 text-[8px] font-black uppercase tracking-wider text-sky-300/70">
            <span>Market</span><span className="text-right">Size</span><span className="text-right">Entry</span><span className="text-right">Price now</span>
          </div>
          {live.length === 0 ? (
            <div className="p-7 text-center">
              <p className="text-sm font-semibold text-slate-200">No open positions</p>
              <p className="mt-1 text-xs text-slate-400">Your open trades will appear here.</p>
            </div>
          ) : live.map((trade, index) => {
            const buy = trade.side !== "SELL";
            const profitKnown = typeof trade.profit === "number";
            return (
              <div key={trade.ticket ?? index} className="border-b border-white/[0.07] px-3 py-3 transition-colors hover:bg-white/[0.025] last:border-b-0">
                <div className="grid grid-cols-[1.15fr_.65fr_.9fr_.9fr] items-center gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black text-white">{trade.symbol}</p>
                    <span className={`mt-1 inline-flex rounded px-1.5 py-0.5 text-[9px] font-black ${buy ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}`}>{buy ? "BUY" : "SELL"}</span>
                  </div>
                  <span className="text-right font-mono text-xs tabular-nums text-slate-200">{trade.lots}</span>
                  <span className="text-right font-mono text-xs tabular-nums text-slate-200">{Number.isFinite(trade.open_price) ? trade.open_price.toFixed(2) : "—"}</span>
                  <span className="text-right font-mono text-xs tabular-nums text-slate-200">{typeof trade.current_price === "number" ? trade.current_price.toFixed(2) : "—"}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-dashed border-white/10 pt-2 text-[10px]">
                  <span className="text-slate-400">Stop {typeof trade.sl === "number" ? trade.sl.toFixed(2) : "—"} · Target {typeof trade.tp === "number" ? trade.tp.toFixed(2) : "—"}</span>
                  <span className={`font-mono font-bold ${profitKnown ? (trade.profit! >= 0 ? "text-emerald-400" : "text-rose-400") : "text-slate-400"}`}>{profitKnown ? new Intl.NumberFormat("en-ZA", { style: "currency", currency: ta?.account_currency || "ZAR", maximumFractionDigits: 2 }).format(trade.profit!) : "P/L —"}</span>
                </div>
              </div>
            );
          })}
          <p className="border-t border-white/10 bg-[#080b10] px-3 py-2.5 text-[9px] text-slate-400">Live account snapshot</p>
        </section>
      )}

      {activeTab === "orders" && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Waiting orders</h2>
            <span className="text-xs text-muted-foreground">{orders.length} waiting</span>
          </div>
          {orders.length === 0 ? (
            <div className="flex items-center gap-3 rounded-xl border bg-card p-4 text-sm text-muted-foreground"><BellRing className="h-4 w-4" />No waiting orders right now.</div>
          ) : orders.map((order) => (
            <div key={order.ticket} className="rounded-2xl border border-white/10 bg-[#080b10] p-3 text-slate-100 shadow-[0_8px_24px_-22px_rgba(14,165,233,.4)]">
              <p className="font-semibold">{order.symbol} · {order.type.replace(/_/g, " ")}</p>
              <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
                <div><p className="text-xs text-muted-foreground">Entry</p><span className="font-mono">{order.entry_price.toFixed(2)}</span></div>
                <div><p className="text-xs text-muted-foreground">Stop loss</p><span className="font-mono">{order.sl?.toFixed(2) ?? "—"}</span></div>
                <div><p className="text-xs text-muted-foreground">Take profit</p><span className="font-mono">{order.tp?.toFixed(2) ?? "—"}</span></div>
              </div>
            </div>
          ))}
        </section>
      )}

      <div className="flex items-start gap-2 rounded-xl bg-muted/40 p-3 text-[11px] leading-relaxed text-muted-foreground">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <p>Not financial advice. Event analysis is educational, not a trade instruction. Markets can react differently from the expected outcome; confirm with price action and manage risk.</p>
      </div>
    </div>
  );
}
