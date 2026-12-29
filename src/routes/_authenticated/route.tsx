import { createFileRoute, redirect, Outlet, Link } from "@tanstack/react-router";
import { Bot, Radio, Settings as SettingsIcon } from "lucide-react";
import { apiGetUser } from "@/lib/mopsentry-api";
import logo from "@/assets/logo-mopsentry-a-clean.png";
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
  { to: "/signals", label: "Signals", icon: Radio },
  { to: "/dashboard", label: "Robot", icon: Bot },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
] as const;mport { createFileRoute, redirect, Outlet, Link } from "@tanstack/react-router";
import { Bot, Radio, Settings as SettingsIcon } from "lucide-react";
import { apiGetUser } from "@/lib/mopsentry-api";
import logo from "@/assets/logo-mopsentry-a-clean.png";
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
    <div className="relative isolate min-h-screen overflow-hidden bg-[#050A14] text-white">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -left-48 top-[-14rem] h-[34rem] w-[34rem] rounded-full bg-blue-600/10 blur-[130px]" />
        <div className="absolute -right-48 top-[35%] h-[32rem] w-[32rem] rounded-full bg-cyan-500/[.05] blur-[140px]" />
      </div>
      <div className="relative z-10 mx-auto min-h-screen w-full max-w-[1600px]">
        <header className="ios-safe-top sticky top-0 z-20 flex h-[66px] items-center justify-center border-b border-white/[.06] bg-[#050A14]/85 px-4 backdrop-blur-2xl">
          <Link to="/dashboard" aria-label="MOPSENTRY home" className="mx-auto"><img src={logo} alt="MOPSENTRY" width={1328} height={316} className="h-7 w-auto sm:h-8" /></Link>
        </header>
        <main className="relative z-10 min-w-0 px-3 pb-28 pt-4 sm:px-6 sm:pt-6 lg:px-9">
          <div className="mx-auto w-full max-w-[1080px]"><Outlet /></div>
        </main>
        <FloatingEALogs />
        <nav aria-label="Main navigation" className="ios-safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#07101E]/95 px-3 pt-2 backdrop-blur-2xl">
          <div className="mx-auto grid max-w-md grid-cols-3 items-end">
            {tabs.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="flex min-h-14 flex-col items-center justify-center gap-1 pb-1 text-[10px] font-semibold text-slate-500 transition-colors hover:text-blue-200" activeProps={{ className: "text-blue-200" }}>
                <span className="grid h-8 w-9 place-items-center rounded-xl"><Icon className="h-[19px] w-[19px]" /></span><span>{label}</span>
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
