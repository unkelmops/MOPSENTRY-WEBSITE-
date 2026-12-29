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
] as const;

function AppLayout() {
  return (
    <div className="mops-app-shell relative isolate min-h-screen overflow-hidden text-foreground">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -left-48 top-[-14rem] h-[34rem] w-[34rem] rounded-full bg-primary/[.09] blur-[130px]" />
        <div className="absolute -right-48 top-[35%] h-[32rem] w-[32rem] rounded-full bg-primary/[.06] blur-[140px]" />
      </div>
      <div className="relative z-10 mx-auto min-h-screen w-full max-w-[1600px]">
        <div className="mops-app-topbar sticky top-0 z-30">
          <div className="mops-announcement" role="status" aria-label="Temporary break announcement">
            <p className="sr-only">Temporary break. We’re taking a short pause while we make a few improvements. We’ll be back shortly.</p>
            <div className="mops-announcement-track" aria-hidden="true">
              <span>TEMPORARY BREAK <i>•</i> We’re taking a short pause while we make a few improvements. We’ll be back shortly.</span>
              <span>TEMPORARY BREAK <i>•</i> We’re taking a short pause while we make a few improvements. We’ll be back shortly.</span>
            </div>
          </div>
          <header className="mops-app-header ios-safe-top flex h-[66px] items-center justify-center px-4">
            <Link to="/dashboard" aria-label="MOPSENTRY home" className="mx-auto"><img src={logo} alt="MOPSENTRY" width={1328} height={316} className="h-9 w-auto bg-transparent object-contain mix-blend-screen sm:h-10" /></Link>
          </header>
        </div>
        <main className="relative z-10 min-w-0 px-3 pb-28 pt-4 sm:px-6 sm:pt-6 lg:px-9">
          <div className="mx-auto w-full max-w-[1080px]"><Outlet /></div>
        </main>
        <FloatingEALogs />
        <nav aria-label="Main navigation" className="mops-app-nav ios-safe-bottom fixed inset-x-0 bottom-0 z-30 px-3 pt-2 backdrop-blur-2xl">
          <div className="mx-auto grid max-w-md grid-cols-3 items-end">
            {tabs.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} activeOptions={{ exact: true }} className="group flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl pb-1 text-[10px] font-semibold text-slate-500 transition-colors hover:text-primary" activeProps={{ className: "text-primary" }}>
                <span className="grid h-8 w-10 place-items-center rounded-xl transition-all group-[.text-primary]:bg-primary/10"><Icon className="h-[19px] w-[19px]" /></span><span>{label}</span>
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
