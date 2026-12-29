import { createFileRoute, redirect, Outlet, Link } from "@tanstack/react-router";
import { Radio, Settings as SettingsIcon } from "lucide-react";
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

function AppLayout() {
  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-[#050A14] text-white">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -left-48 top-[-14rem] h-[34rem] w-[34rem] rounded-full bg-blue-600/10 blur-[130px]" />
        <div className="absolute -right-48 top-[35%] h-[32rem] w-[32rem] rounded-full bg-cyan-500/[.05] blur-[140px]" />
      </div>
      <div className="relative z-10 mx-auto min-h-screen w-full max-w-[1600px]">
        <header className="ios-safe-top sticky top-0 z-20 grid h-[66px] grid-cols-3 items-center border-b border-white/[.06] bg-[#050A14]/85 px-4 backdrop-blur-2xl sm:px-7">
          <Link to="/signals" className="inline-flex w-fit items-center gap-2 text-[11px] font-semibold text-slate-400 transition hover:text-blue-200"><Radio className="h-4 w-4" /><span>Signals</span></Link>
          <Link to="/dashboard" aria-label="MOPSENTRY home" className="mx-auto"><img src={logo} alt="MOPSENTRY" width={1328} height={316} className="h-7 w-auto sm:h-8" /></Link>
          <Link to="/settings" className="ml-auto inline-flex w-fit items-center gap-2 text-[11px] font-semibold text-slate-400 transition hover:text-blue-200"><span>Settings</span><SettingsIcon className="h-4 w-4" /></Link>
        </header>
        <main className="relative z-10 min-w-0 px-3 pb-20 pt-4 sm:px-6 sm:pt-6 lg:px-9">
          <div className="mx-auto w-full max-w-[1080px]"><Outlet /></div>
        </main>
        <FloatingEALogs />
      </div>
    </div>
  );
}
