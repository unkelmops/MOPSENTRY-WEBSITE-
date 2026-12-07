import { createFileRoute, redirect, Outlet, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, Bot, Radio, Link2, LogOut, MoreVertical, UserRound, Server, Settings as SettingsIcon, ShieldCheck } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemePicker } from "@/components/theme-picker";
import { useEffect, useState } from "react";
import { apiGetUser, apiRequest, apiSignOut } from "@/lib/mopsentry-api";
import logo from "@/assets/logo-mopsentry-a-clean.png";
import { FloatingActivityLogs } from "@/components/floating-activity-logs";
import { FloatingEALogs } from "@/components/floating-ea-logs";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const user = await apiGetUser();
    if (!user) throw redirect({ to: "/auth" });
    return { user };
  },
  component: AppLayout,
});

const tabs = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/control", label: "Robot", icon: Bot },
  { to: "/signals", label: "Signals", icon: Radio },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
] as const;

function AppLayout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [currency, setCurrency] = useState("ZAR");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isOwner, setIsOwner] = useState(false);

  useEffect(() => {
    let active = true;
    void apiRequest<{ role: string }>("/api/profile")
      .then((profile) => { if (active) setIsOwner(profile.role === "owner"); })
      .catch(() => { if (active) setIsOwner(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => { try { const saved = localStorage.getItem("mopsentry-currency"); if (saved && /^[A-Z]{3}$/.test(saved)) setCurrency(saved); } catch { /* optional storage */ } }, []);
  const changeCurrency = (next: string) => { setCurrency(next); try { localStorage.setItem("mopsentry-currency", next); } catch { /* current session only */ } window.dispatchEvent(new Event("mopsentry-currency-change")); };
  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await apiSignOut();
    navigate({ to: "/auth", replace: true });
  };
  return (
    <div className="relative isolate mx-auto flex min-h-screen max-w-7xl flex-col bg-glow">
      <header className="ios-safe-top relative z-10 flex items-center justify-between px-5 pt-6 pb-3">
        <img
          src={logo}
          alt="MOPSENTRY EA"
          width={1328}
          height={316}
          loading="lazy"
          className="h-10 w-auto"
        />
        <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
          <SheetTrigger asChild>
            <button aria-label="Settings" className="rounded-lg p-2 text-muted-foreground hover:bg-accent">
              <MoreVertical className="h-5 w-5" />
            </button>
          </SheetTrigger>
          <SheetContent side="right" className="overflow-y-auto">
            <SheetHeader><SheetTitle>Settings</SheetTitle></SheetHeader>
            <div className="space-y-6 px-4 pb-6">
              <section>
                <p className="mb-2 text-sm font-medium">Theme</p>
                <ThemePicker />
              </section>
              <section>
                <label htmlFor="mopsentry-display-currency" className="mb-2 block text-sm font-medium">Display currency</label>
                <select
                  id="mopsentry-display-currency"
                  value={currency}
                  onChange={(event) => changeCurrency(event.target.value)}
                  className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="ZAR">South African Rand (R)</option>
                  <option value="USD">US Dollar ($)</option>
                  <option value="EUR">Euro (€)</option>
                  <option value="GBP">Pound Sterling (£)</option>
                </select>
                <p className="mt-1 text-xs text-muted-foreground">Account amounts are converted for display when a current exchange rate is available.</p>
              </section>
              {isOwner && (
                <Link
                  to="/admin"
                  onClick={() => setSettingsOpen(false)}
                  className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm transition-colors hover:bg-accent"
                >
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  <span><span className="block font-medium">Admin dashboard</span><span className="text-xs text-muted-foreground">Manage customers and EA diagnostics</span></span>
                  <Link2 className="ml-auto h-4 w-4 text-muted-foreground" />
                </Link>
              )}
              <Link
                to="/vps"
                className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm transition-colors hover:bg-accent"
              >
                <Server className="h-4 w-4 text-primary" />
                <span><span className="block font-medium">VPS subscription</span><span className="text-xs text-muted-foreground">Plans, payment, setup and service status</span></span>
                <Link2 className="ml-auto h-4 w-4 text-muted-foreground" />
              </Link>
              <Link
                to="/account"
                className="flex items-center gap-3 rounded-xl border bg-card p-3 text-sm transition-colors hover:bg-accent"
              >
                <UserRound className="h-4 w-4 text-primary" />
                <span><span className="block font-medium">Account connection</span><span className="text-xs text-muted-foreground">Broker details and connection key</span></span>
                <Link2 className="ml-auto h-4 w-4 text-muted-foreground" />
              </Link>
              <button onClick={signOut} className="flex w-full items-center gap-2 rounded-lg border p-3 text-sm text-muted-foreground hover:bg-accent">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </div>
          </SheetContent>
        </Sheet>
      </header>
      <main className="relative z-10 flex-1 px-5 pb-40 md:px-8">
        <Outlet />
      </main>
      <FloatingActivityLogs />
      <FloatingEALogs />
      <nav aria-label="Main navigation" className="ios-safe-bottom fixed inset-x-0 bottom-0 z-20 mx-auto max-w-7xl border-t bg-card/95 px-5 pt-2 backdrop-blur-xl">
        <div className="grid grid-cols-4 items-end">
          {tabs.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex min-h-14 flex-col items-center justify-center gap-1 pb-1 text-[11px] font-medium text-muted-foreground transition-colors"
              activeProps={{ className: "text-primary" }}
            >
              {label === "Robot" ? (
                <span className="grid h-11 w-11 -translate-y-2 place-items-center rounded-full border border-primary/50 bg-primary text-primary-foreground shadow-glow">
                  <Icon className="h-5 w-5" />
                </span>
              ) : (
                <Icon className="h-5 w-5" />
              )}
              <span className={label === "Robot" ? "-mt-2" : ""}>{label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
