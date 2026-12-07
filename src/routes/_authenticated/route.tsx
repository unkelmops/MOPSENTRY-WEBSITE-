import { createFileRoute, redirect, Outlet, Link } from "@tanstack/react-router";
import { LayoutDashboard, Bot, Radio, Settings as SettingsIcon } from "lucide-react";
import { apiGetUser } from "@/lib/mopsentry-api";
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
  return (
    <div className="relative isolate mx-auto flex min-h-screen max-w-7xl flex-col bg-glow">
      <header className="ios-safe-top relative z-10 flex items-center justify-start px-5 pt-6 pb-3">
        <img
          src={logo}
          alt="MOPSENTRY EA"
          width={1328}
          height={316}
          loading="lazy"
          className="h-10 w-auto"
        />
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
