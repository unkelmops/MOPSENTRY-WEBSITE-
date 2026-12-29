import { createFileRoute, redirect, Outlet, Link } from "@tanstack/react-router";
import { LayoutDashboard, Bot, Radio, Settings as SettingsIcon, ChevronRight, CircleHelp, ShieldCheck } from "lucide-react";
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
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard, detail: "Account overview" },
  { to: "/control", label: "Robot centre", icon: Bot, detail: "Configure and control EA" },
  { to: "/signals", label: "Signals", icon: Radio, detail: "Market events and insights" },
  { to: "/settings", label: "Settings", icon: SettingsIcon, detail: "Profile and preferences" },
] as const;

function AppLayout() {
  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-[#050A14] text-white">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -left-48 top-[-14rem] h-[34rem] w-[34rem] rounded-full bg-blue-600/15 blur-[130px]" />
        <div className="absolute -right-48 top-[35%] h-[32rem] w-[32rem] rounded-full bg-cyan-500/[0.07] blur-[140px]" />
        <div className="absolute inset-0 opacity-[0.09] [background-image:linear-gradient(rgba(96,165,250,.18)_1px,transparent_1px),linear-gradient(90deg,rgba(96,165,250,.18)_1px,transparent_1px)] [background-size:52px_52px] [mask-image:linear-gradient(to_bottom,black,transparent_78%)]" />
      </div>
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1600px]">
        <aside className="ios-safe-top hidden w-[252px] shrink-0 flex-col border-r border-white/[0.07] bg-[#07101E]/85 px-5 py-7 backdrop-blur-2xl lg:flex">
          <Link to="/dashboard" aria-label="MOPSENTRY overview" className="mb-10 inline-flex items-center"><img src={logo} alt="MOPSENTRY" width={1328} height={316} className="h-9 w-auto" /></Link>
          <div className="mb-3 px-3 text-[9px] font-black uppercase tracking-[.24em] text-slate-500">Workspace</div>
          <nav aria-label="Main navigation" className="space-y-1">
            {tabs.map(({ to, label, icon: Icon, detail }) => (
              <Link key={to} to={to} className="group flex items-center gap-3 rounded-xl border border-transparent px-3 py-3 text-slate-400 transition-all hover:border-white/[0.06] hover:bg-white/[0.04] hover:text-white" activeProps={{ className: "border-blue-300/20 bg-blue-400/[0.10] text-white shadow-[inset_2px_0_0_#60A5FA]" }}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/[0.035] text-slate-400 transition-colors group-hover:text-blue-200"><Icon className="h-[18px] w-[18px]" /></span>
                <span className="min-w-0 flex-1"><span className="block text-xs font-bold">{label}</span><span className="mt-0.5 block text-[9px] text-slate-500">{detail}</span></span>
                <ChevronRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-50" />
              </Link>
            ))}
          </nav>
          <div className="mt-auto space-y-3">
            <div className="rounded-2xl border border-blue-300/15 bg-gradient-to-br from-blue-400/[0.10] to-cyan-400/[0.025] p-4">
              <div className="flex items-center gap-2 text-blue-200"><ShieldCheck className="h-4 w-4" /><span className="text-[9px] font-black uppercase tracking-[.16em]">MOPSENTRY protected</span></div>
              <p className="mt-2 text-[10px] leading-5 text-slate-400">Your workspace, robot settings and account access in one place.</p>
            </div>
            <a href="mailto:support@mopsentry.com" className="flex items-center gap-2 px-3 py-2 text-[10px] font-semibold text-slate-500 transition hover:text-blue-200"><CircleHelp className="h-4 w-4" /> Support</a>
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="ios-safe-top sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-white/[0.07] bg-[#050A14]/80 px-4 backdrop-blur-2xl sm:px-7 lg:px-9">
            <Link to="/dashboard" aria-label="MOPSENTRY overview" className="lg:hidden"><img src={logo} alt="MOPSENTRY" width={1328} height={316} className="h-8 w-auto" /></Link>
            <div className="hidden lg:block"><p className="text-[9px] font-black uppercase tracking-[.22em] text-blue-300">MOPSENTRY / WORKSPACE</p><p className="mt-0.5 text-xs font-semibold text-slate-300">Trading command environment</p></div>
            <div className="ml-auto flex items-center gap-2 rounded-full border border-blue-300/15 bg-blue-400/[0.06] px-3 py-2"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-300 shadow-[0_0_10px_#67E8F9]" /><span className="text-[9px] font-bold uppercase tracking-[.12em] text-blue-100">Workspace secured</span></div>
          </header>
          <main className="relative z-10 min-w-0 flex-1 px-4 pb-32 pt-5 sm:px-7 sm:pt-7 lg:px-9 lg:pb-12"><div className="mx-auto w-full max-w-[1320px]"><Outlet /></div></main>
          <FloatingEALogs />
          <nav aria-label="Main navigation" className="ios-safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#07101E]/95 px-3 pt-2 backdrop-blur-2xl lg:hidden">
            <div className="mx-auto grid max-w-xl grid-cols-4 items-end">
              {tabs.map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to} className="flex min-h-14 flex-col items-center justify-center gap-1 pb-1 text-[10px] font-semibold text-slate-500 transition-colors" activeProps={{ className: "text-blue-200" }}>
                  <span className="grid h-8 w-9 place-items-center rounded-xl"><Icon className="h-[19px] w-[19px]" /></span><span>{label === "Robot centre" ? "Robot" : label}</span>
                </Link>
              ))}
            </div>
          </nav>
        </div>
      </div>
    </div>
  );
}
