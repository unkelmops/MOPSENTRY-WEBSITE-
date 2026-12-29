import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { robotSettingsQuery } from "@/lib/robot-settings";
import { useEffect, useState } from "react";
import { ArrowUpRight, Bot, LogOut, Palette, Server, SlidersHorizontal, UserRound, Wallet, ShieldCheck } from "lucide-react";
import { ThemePicker } from "@/components/theme-picker";
import { apiRequest, apiSignOut } from "@/lib/mopsentry-api";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — MOPSENTRY EA" }] }),
  component: Settings,
});

function Settings() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [currency, setCurrency] = useState("ZAR");
  const [isOwner, setIsOwner] = useState(false);
  const { data: robotSettings } = useQuery(robotSettingsQuery);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("mopsentry-currency");
      if (saved && /^[A-Z]{3}$/.test(saved)) setCurrency(saved);
    } catch { /* optional storage */ }
    let active = true;
    void apiRequest<{ role: string }>("/api/profile")
      .then((profile) => { if (active) setIsOwner(profile.role === "owner"); })
      .catch(() => { if (active) setIsOwner(false); });
    return () => { active = false; };
  }, []);

  const changeCurrency = (next: string) => {
    setCurrency(next);
    try { localStorage.setItem("mopsentry-currency", next); } catch { /* optional storage */ }
    window.dispatchEvent(new Event("mopsentry-currency-change"));
  };

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await apiSignOut();
    navigate({ to: "/auth", replace: true });
  };

  const destinations = [
    ...(isOwner ? [{ to: "/admin" as const, title: "Admin dashboard", description: "Manage customers, access and EA diagnostics", icon: ShieldCheck }] : []),
    { to: "/account" as const, title: "Account connection", description: "Broker platform, server and EA connection key", icon: UserRound },
    { to: "/vps" as const, title: "VPS subscription", description: "Packages, payment, setup and service status", icon: Server },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 pb-24">
      <header className="rounded-3xl border border-sky-400/20 bg-[radial-gradient(ellipse_at_top_left,rgba(34,211,238,.14),transparent_55%),linear-gradient(135deg,hsl(var(--card)),rgba(7,16,33,.92))] p-5 shadow-[0_18px_65px_-35px_rgba(34,211,238,.35)] sm:p-6">
        <p className="text-[10px] font-bold uppercase tracking-[.24em] text-cyan-300">MOPSENTRY / PREFERENCES</p>
        <h1 className="mt-2 text-2xl font-black tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage appearance, currency, account access and preferences.</p>
      </header>

      <section className="rounded-2xl border border-cyan-300/20 bg-card p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2"><Bot className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold">Robot configuration</h2></div>
        <p className="mb-3 text-xs text-muted-foreground">Manage your markets, strategy, timeframes and trade protection here. The Robot screen stays simple for everyday use.</p>
        <div className="mb-4 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg border border-white/10 bg-background/50 p-3"><span className="block text-muted-foreground">Strategy</span><strong className="mt-1 block text-foreground">{robotSettings?.strategy === "scalper" ? "Aggressive Trend" : "Standard Trend"}</strong></div>
          <div className="rounded-lg border border-white/10 bg-background/50 p-3"><span className="block text-muted-foreground">Markets</span><strong className="mt-1 block text-foreground">{robotSettings?.pairs?.length ?? 0} selected</strong></div>
        </div>
        <a href="/dashboard?configure=1" className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 px-4 text-xs font-black text-white"><SlidersHorizontal className="h-4 w-4" /> Edit EA configuration</a>
      </section>

      <section className="rounded-2xl border bg-card p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2"><Palette className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold">Appearance</h2></div>
        <p className="mb-4 text-xs text-muted-foreground">Choose the accent colour used across MOPSENTRY.</p>
        <ThemePicker />
      </section>

      <section className="rounded-2xl border bg-card p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2"><Wallet className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold">Display currency</h2></div>
        <select id="mopsentry-display-currency" value={currency} onChange={(event) => changeCurrency(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground">
          <option value="ZAR">South African Rand (R)</option>
          <option value="USD">US Dollar ($)</option>
          <option value="EUR">Euro (€)</option>
          <option value="GBP">Pound Sterling (£)</option>
        </select>
        <p className="mt-2 text-xs text-muted-foreground">Account amounts use this display currency when a current exchange rate is available.</p>
      </section>

      <section className="space-y-2">
        {destinations.map(({ to, title, description, icon: Icon }) => (
          <Link key={to} to={to} className="flex items-center gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent/40">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{description}</span></span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>
        ))}
      </section>

      <button onClick={signOut} className="flex w-full items-center gap-3 rounded-2xl border border-rose-400/20 bg-rose-500/[0.04] p-4 text-left text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-500/10">
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </div>
  );
}
