import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft, ArrowRight, CheckCircle2, Clock3, CreditCard,
  Headset, MonitorDown, Server, ShieldCheck, Zap, Phone, Mail, MessageCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiGetUser, apiRequest } from "@/lib/mopsentry-api";
import { cn } from "@/lib/utils";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import logo from "@/assets/logo-mopsentry-a-clean.png";

export const Route = createFileRoute("/vps")({
  head: () => ({
    meta: [
      { title: "Managed VPS Hosting — MOPSENTRY" },
      { name: "description", content: "A managed Windows VPS for your MT5 terminal and MOPSENTRY EA, with subscription support from MOPSENTRY." },
    ],
  }),
  component: VpsPage,
});

const benefits = [
  { icon: Server, title: "Windows VPS hosting", text: "A remote Windows machine hosted in a data centre, designed to keep your MT5 terminal running." },
  { icon: MonitorDown, title: "Account capacity by package", text: "Each package includes a clear limit on how many MT5 trading accounts you can connect." },
  { icon: Headset, title: "Managed by MOPSENTRY", text: "We coordinate the VPS subscription, renewal reminders and setup support." },
];

const steps = [
  { number: "01", title: "Choose your VPS", text: "Choose a 3, 6 or 12-month subscription term." },
  { number: "02", title: "Choose your package", text: "Select the Windows VPS tier that fits your MT5 setup while signed in to MOPSENTRY." },
  { number: "03", title: "Payment and provisioning", text: "MOPSENTRY reviews supplier availability, confirms final pricing and contacts you to arrange payment and setup manually." },
];

function VpsPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [billingMonths, setBillingMonths] = useState<3 | 6 | 12>(3);
  const [selectedPackage, setSelectedPackage] = useState<{name:string;monthly:number;accounts:number;spec:string;fit:string;tag:string}|null>(null);
  const [reviewingOrder, setReviewingOrder] = useState(false);
  const [popupAnchor, setPopupAnchor] = useState<{top:number;left:number;width:number}|null>(null);
  useEffect(() => {
    if (!selectedPackage) return;
    const scrollY = window.scrollY;
    const body = document.body;
    const html = document.documentElement;
    const previous = { position: body.style.position, top: body.style.top, width: body.style.width, overflow: body.style.overflow, htmlOverflow: html.style.overflow };
    html.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.width = "100%";
    body.style.overflow = "hidden";
    return () => {
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.width = previous.width;
      body.style.overflow = previous.overflow;
      html.style.overflow = previous.htmlOverflow;
      window.scrollTo(0, scrollY);
    };
  }, [selectedPackage]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [orderReference, setOrderReference] = useState("");
  const [latestOrder, setLatestOrder] = useState<any>(null);

  const loadLatestOrder = async () => {
    const user = await apiGetUser();
    if (!user) { setLatestOrder(null); return; }
    const result = await apiRequest<{order:any}>("/api/vps/orders");
    setLatestOrder(result.order ?? null);
  };

  const submitVpsOrder = async () => {
    if (!selectedPackage || submitting) return;
    setSubmitting(true); setOrderError(""); setOrderReference("");
    try {
      const data = await apiRequest<{success:boolean;order:{order_reference:string};message:string}>("/api/vps/orders", {
        method:"POST", body:JSON.stringify({packageCode:selectedPackage.name.toLowerCase(),termMonths:billingMonths,customerName,customerPhone,customerNotes}),
      });
      if (!data?.success) throw new Error("Unable to submit your VPS order.");
      setOrderReference(data.order.order_reference);
      setSelectedPackage(null); setReviewingOrder(false); setCustomerName(""); setCustomerPhone(""); setCustomerNotes("");
      await loadLatestOrder();
    } catch (error) {
      setOrderError(error instanceof Error ? error.message : "Unable to submit your VPS order.");
    } finally { setSubmitting(false); }
  };
  useEffect(() => {
    let mounted = true;
    void apiGetUser().then((user) => { if (mounted) setSignedIn(Boolean(user)); });
    void loadLatestOrder();
    const orderTimer = window.setInterval(() => { if (mounted) void loadLatestOrder(); }, 15000);
    return () => { mounted = false; window.clearInterval(orderTimer); };
  }, []);
  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#070b14] text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[34rem] w-[34rem] -translate-x-1/2 rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute right-[-8rem] top-[32rem] h-80 w-80 rounded-full bg-cyan-500/10 blur-[100px]" />
        <div className="absolute inset-0 opacity-[0.1] [background-image:linear-gradient(rgba(148,163,184,0.16)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.16)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:linear-gradient(to_bottom,black,transparent_82%)]" />
      </div>

      <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-6 sm:px-8 lg:px-10">
        <header className="flex items-center justify-between gap-4">
          <Link to="/" aria-label="MOPSENTRY home"><img src={logo} alt="MOPSENTRY" width={1328} height={316} className="h-9 w-auto sm:h-11" /></Link>
          <Button asChild size="sm" variant="outline" className="rounded-xl border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white">
            <Link to={signedIn ? "/dashboard" : "/"}><ArrowLeft className="mr-2 h-4 w-4" /> {signedIn ? "Back to MOPSENTRY" : "Back to home"}</Link>
          </Button>
        </header>

        <section className="grid flex-1 items-center gap-12 py-16 lg:grid-cols-[1fr_0.8fr] lg:gap-16">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-300/10 px-3 py-1.5 text-xs font-medium text-cyan-100">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(103,232,249,0.9)]" />
              MOPSENTRY MANAGED HOSTING
            </div>
            <h1 className="mt-7 text-5xl font-black leading-[1.02] tracking-[-0.055em] sm:text-6xl">
              Your MT5 setup.
              <span className="mt-2 block bg-gradient-to-r from-blue-300 via-cyan-200 to-sky-400 bg-clip-text text-transparent">Always within reach.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              Keep your MT5 trading accounts running on a remote Windows VPS while your personal computer is off. MOPSENTRY manages the hosting subscription and helps coordinate your setup.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="h-12 rounded-xl bg-blue-500 px-7 font-semibold text-white shadow-[0_0_32px_rgba(59,130,246,0.35)] hover:bg-blue-400">
                {signedIn ? <a href="#packages">View VPS packages <ArrowRight className="ml-2 inline h-4 w-4" /></a> : <Link to="/auth">Sign in to choose a package <ArrowRight className="ml-2 inline h-4 w-4" /></Link>}
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-xl border-white/20 bg-white/5 px-7 text-white hover:bg-white/10 hover:text-white">
                <a href="#how-it-works">How it works</a>
              </Button>
            </div>
            <p className="mt-5 text-xs leading-5 text-slate-500">A VPS improves availability; it does not guarantee uninterrupted service, trading results or profits. Broker execution and market risks still apply.</p>
          </div>

          <aside className="relative mx-auto w-full max-w-md">
            <div aria-hidden="true" className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-blue-500/20 via-cyan-400/10 to-transparent blur-2xl" />
            <div className="relative rounded-[2rem] border border-blue-300/25 bg-gradient-to-br from-blue-500/15 to-white/[0.035] p-6 shadow-[0_30px_100px_rgba(0,0,0,0.5)] backdrop-blur-xl">
              <div className="flex items-center gap-2 text-cyan-200"><Server className="h-5 w-5" /><span className="text-xs font-bold uppercase tracking-[0.18em]">Managed VPS · Flexible terms</span></div>
              <p className="mt-6 text-3xl font-black tracking-tight">Five MOPSENTRY VPS tiers</p>
              <p className="mt-2 text-[11px] text-cyan-200/80">Choose from entry-level hosting through to higher-memory MT5 environments.</p>
              <p className="mt-2 text-sm text-slate-400">One customer · One Windows VPS · account capacity depends on your package</p>
              <div className="my-6 h-px bg-white/10" />
              <ul className="space-y-3 text-sm text-slate-200">
                {["Windows VPS hosting", "Package-based account capacity", "Initial setup assistance", "Subscription and renewal coordination", "Secure delivery of VPS access details"].map((item) => (
                  <li key={item} className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />{item}</li>
                ))}
              </ul>
              <div className="mt-8 rounded-xl border border-emerald-300/20 bg-emerald-300/[0.08] p-3 text-center">
                <p className="text-sm font-black tracking-wide text-emerald-200">VPS ORDER REQUESTS OPEN</p>
                <p className="mt-1 text-[11px] leading-5 text-slate-300">Submit an order request. Payment is not available yet; our team will contact you and arrange the next steps manually.</p>
              </div>
            </div>
          </aside>
        </section>

        <section id="packages" className="scroll-mt-8 border-t border-white/10 py-12">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-300">MOPSENTRY VPS packages</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Choose the power behind your MT5 setup.</h2>
            <p className="mt-3 text-sm leading-6 text-slate-400">Five Windows VPS options, presented and managed under the MOPSENTRY brand. Choose a subscription term that suits your budget.</p>
            <p className="mt-3 text-[11px] leading-5 text-amber-200/80">Choose your subscription period and submit a tracked order request. No payment is collected. MOPSENTRY will confirm availability, final pricing and fulfilment manually.</p>
          </div>
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Subscription duration">{([{months:3,label:"3 months"},{months:6,label:"6 months"},{months:12,label:"1 year"}] as const).map((term) => <button key={term.months} type="button" aria-pressed={billingMonths === term.months} onClick={() => setBillingMonths(term.months)} className={cn("rounded-lg px-4 py-2 text-xs font-bold",billingMonths === term.months ? "bg-blue-500 text-white" : "bg-white/5 text-slate-300")}>{term.label}</button>)}</div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              { name: "STARTER", monthly: 189, accounts: 1, spec: "1 vCPU · 1 GB RAM · 25 GB NVMe", fit: "For one MOPSENTRY trading account and a lightweight MT5 setup.", tag: "ENTRY" },
              { name: "PRO", monthly: 239, accounts: 2, spec: "1 vCPU · 2 GB RAM · 35 GB NVMe", fit: "For two accounts with extra memory for charts and indicators.", tag: "ESSENTIAL" },
              { name: "TURBO", monthly: 299, accounts: 3, spec: "2 vCPU · 3 GB RAM · 40 GB NVMe", fit: "For up to three accounts and a busier automated trading setup.", tag: "POPULAR" },
              { name: "BOOST", monthly: 799, accounts: 5, spec: "4 vCPU · 6 GB RAM · 80 GB NVMe", fit: "For up to five accounts with more processing headroom.", tag: "PERFORMANCE" },
              { name: "SUPER", monthly: 1269, accounts: 8, spec: "4 vCPU · 12 GB RAM · 150 GB NVMe", fit: "For up to eight accounts and demanding multi-account workloads.", tag: "PREMIUM" },
            ].map((plan) => (
              <article key={plan.name} className="relative overflow-hidden rounded-2xl border border-blue-300/15 bg-gradient-to-b from-blue-400/[0.09] to-white/[0.025] p-5 shadow-[0_18px_55px_rgba(0,0,0,0.18)]">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[10px] font-black tracking-[0.2em] text-cyan-200">{plan.tag}</span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[9px] font-bold text-slate-300">WINDOWS VPS</span>
                </div>
                <h3 className="mt-4 text-xl font-black tracking-wide">{plan.name}</h3>
                <p className="mt-2 text-3xl font-black tracking-tight">R{plan.monthly.toLocaleString("en-ZA")}<span className="ml-1 text-xs font-medium text-slate-400">/ month</span></p>
                <p className="mt-1 text-xs font-semibold text-cyan-200">{billingMonths}-month total: R{(plan.monthly * billingMonths).toLocaleString("en-ZA")}</p>
                <div className="my-4 h-px bg-white/10" />
                <p className="text-sm font-semibold text-slate-100">{plan.spec}</p>
                <p className="mt-2 text-xs font-bold text-cyan-200">{plan.accounts} account{plan.accounts === 1 ? "" : "s"} included</p>
                <p className="mt-2 text-xs leading-5 text-slate-400">{plan.fit}</p>
                <ul className="mt-4 space-y-2 text-xs text-slate-300">
                  {["Windows Server licence", "RDP and Administrator access", "NVMe storage and 1 Gbps uplink", "MOPSENTRY setup coordination"].map((item) => <li key={item} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-cyan-300" />{item}</li>)}
                </ul>
                {signedIn ? <Button type="button" variant="outline" onClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); const popupWidth = Math.min(560, window.innerWidth - 24); const popupMaxHeight = Math.min(760, window.innerHeight * 0.88); setPopupAnchor({ top: Math.max(12, Math.min(rect.top, window.innerHeight - popupMaxHeight - 12)), left: Math.max(12, Math.min(rect.left, window.innerWidth - popupWidth - 12)), width: popupWidth }); setSelectedPackage(plan); setReviewingOrder(false); setOrderError(""); setOrderReference(""); }} className="mt-5 h-10 w-full rounded-xl border-blue-300/25 bg-blue-400/10 text-cyan-100 hover:bg-blue-400/20 hover:text-white">
                  REQUEST THIS VPS <ArrowRight className="ml-2 h-4 w-4" />
                </Button> : <Button asChild variant="outline" className="mt-5 h-10 w-full rounded-xl border-blue-300/25 bg-blue-400/10 text-cyan-100 hover:bg-blue-400/20 hover:text-white">
                  <Link to="/auth">SIGN IN TO ORDER <ArrowRight className="ml-2 h-4 w-4" /></Link>
                </Button>}
              </article>
            ))}
          </div>
          <p className="mt-4 text-[10px] leading-5 text-slate-500">*Prices shown are provisional MOPSENTRY customer prices. The selected term total is calculated from the displayed monthly rate; any final discounts, taxes or fees will be shown clearly before payment. No payment is currently required.</p>
        </section>

        {selectedPackage && createPortal(<div className="fixed inset-0 z-[100] bg-black/55 backdrop-blur-md" role="presentation" onClick={() => { setSelectedPackage(null); setReviewingOrder(false); setPopupAnchor(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="vps-order-title" onClick={(event) => event.stopPropagation()} style={{ position: "fixed", top: popupAnchor?.top ?? 12, left: popupAnchor?.left ?? 12, width: popupAnchor?.width ?? "calc(100vw - 24px)", maxHeight: "88dvh" }} className="overscroll-contain overflow-y-auto rounded-2xl border border-cyan-300/25 bg-[#0b1220] p-5 shadow-[0_30px_100px_rgba(0,0,0,0.7)] sm:p-7">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">{reviewingOrder ? "Review your request" : "VPS order request"}</p>
            <h2 id="vps-order-title" className="mt-2 text-2xl font-black">{selectedPackage.name} · {billingMonths} months</h2>
            {orderError && <p role="alert" className="mt-4 rounded-lg border border-rose-300/20 bg-rose-300/10 p-3 text-sm text-rose-200">{orderError}</p>}
            {!reviewingOrder ? <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setReviewingOrder(true); }} className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 sm:col-span-2">
                <div className="flex items-center justify-between gap-3"><span className="text-sm font-bold">{selectedPackage.name} package</span><span className="text-xs text-cyan-200">{selectedPackage.accounts} account{selectedPackage.accounts === 1 ? "" : "s"}</span></div>
                <p className="mt-2 text-xs text-slate-300">{selectedPackage.spec}</p>
                <p className="mt-1 text-xs text-slate-400">{selectedPackage.fit}</p>
                <div className="mt-3 flex items-end justify-between border-t border-white/10 pt-3"><span className="text-xs text-slate-400">{billingMonths}-month provisional total</span><strong className="text-xl">R{(selectedPackage.monthly * billingMonths).toLocaleString("en-ZA")}</strong></div>
              </div>
              <label className="text-xs text-slate-300">Full name<input required maxLength={100} value={customerName} onChange={e=>setCustomerName(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#070b14] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300" placeholder="Your full name" /></label>
              <label className="text-xs text-slate-300">Phone / WhatsApp<input required maxLength={30} value={customerPhone} onChange={e=>setCustomerPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#070b14] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300" placeholder="e.g. 073 000 0000" /></label>
              <label className="text-xs text-slate-300 sm:col-span-2">Additional notes (optional)<textarea maxLength={500} value={customerNotes} onChange={e=>setCustomerNotes(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-white/15 bg-[#070b14] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300" placeholder="Anything we should know?" /></label>
              <p className="rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs leading-5 text-amber-100 sm:col-span-2">This is an order request, not a payment. MOPSENTRY will confirm supplier availability and the final price with you before any payment is arranged. Nothing will be charged at this stage.</p>
              <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" className="bg-blue-500 text-white hover:bg-blue-400">REVIEW ORDER</Button><Button type="button" variant="outline" onClick={()=>{setSelectedPackage(null);setReviewingOrder(false);setPopupAnchor(null);}} className="border-white/15 bg-white/5 text-white">CANCEL</Button></div>
            </form> : <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">Order summary</p>
                <div className="mt-3 flex justify-between gap-4 text-sm"><span className="text-slate-400">Package</span><strong>{selectedPackage.name}</strong></div>
                <div className="mt-2 flex justify-between gap-4 text-sm"><span className="text-slate-400">Account capacity</span><strong>{selectedPackage.accounts} account{selectedPackage.accounts === 1 ? "" : "s"}</strong></div>
                <div className="mt-2 flex justify-between gap-4 text-sm"><span className="text-slate-400">Resources</span><strong className="text-right">{selectedPackage.spec}</strong></div>
                <div className="mt-2 flex justify-between gap-4 text-sm"><span className="text-slate-400">Duration</span><strong>{billingMonths} months</strong></div>
                <div className="mt-2 flex justify-between gap-4 text-sm"><span className="text-slate-400">Name</span><strong className="text-right">{customerName}</strong></div>
                <div className="mt-2 flex justify-between gap-4 text-sm"><span className="text-slate-400">Phone</span><strong>{customerPhone}</strong></div>
                {customerNotes.trim() ? <div className="mt-2 text-sm"><span className="text-slate-400">Notes</span><p className="mt-1">{customerNotes}</p></div> : null}
                <div className="mt-4 border-t border-white/10 pt-4"><p className="text-xs font-bold uppercase tracking-wider text-cyan-300">Included with this package</p><ul className="mt-2 space-y-1.5 text-xs text-slate-300"><li>• Windows Server licence</li><li>• Remote Desktop and Administrator access</li><li>• NVMe storage and 1 Gbps network connection</li><li>• MOPSENTRY initial setup coordination</li></ul></div>
                <div className="mt-4 flex items-end justify-between border-t border-white/10 pt-4"><span className="text-sm text-slate-400">Provisional total</span><strong className="text-2xl">R{(selectedPackage.monthly * billingMonths).toLocaleString("en-ZA")}</strong></div>
              </div>
              <p className="text-xs leading-5 text-amber-100">Please check these details carefully. Confirming creates a request for MOPSENTRY to review; it does not collect payment or automatically provision a VPS. Final availability and pricing will be confirmed with you.</p>
              <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={()=>setReviewingOrder(false)} className="border-white/15 bg-white/5 text-white">BACK TO EDIT</Button><Button type="button" disabled={submitting} onClick={submitVpsOrder} className="bg-blue-500 text-white hover:bg-blue-400">{submitting ? "SENDING REQUEST…" : "CONFIRM ORDER REQUEST"}</Button></div>
            </div>}
          </section>
        </div>, document.body)}
        {orderReference && <div role="status" className="my-5 rounded-xl border border-emerald-300/25 bg-emerald-300/[0.07] p-4 text-sm text-emerald-100"><strong>ORDER RECEIVED · {orderReference}</strong><p className="mt-1 text-xs leading-5 text-slate-300">Your request is saved. No payment was collected. MOPSENTRY will contact you to confirm availability, final pricing and fulfilment. Email confirmation will be sent once the Formspree connection is configured.</p></div>}
        {latestOrder && <div className="my-5 rounded-xl border border-white/10 bg-white/[0.04] p-4"><p className="text-xs font-bold uppercase tracking-wider text-cyan-300">Latest VPS order</p><p className="mt-2 font-bold">{latestOrder.order_reference} · {latestOrder.package_name || "VPS"} · {latestOrder.term_months || "—"} months · {({ STARTER: 1, PRO: 2, TURBO: 3, BOOST: 5, SUPER: 8 } as Record<string, number>)[latestOrder.package_name || ""] ?? "—"} accounts</p><p className="mt-1 text-xs text-slate-300">Status: {String(latestOrder.status).replaceAll("_"," ").toUpperCase()} · R{(latestOrder.amount_minor/100).toLocaleString("en-ZA",{minimumFractionDigits:2})}</p></div>}
        <section className="grid gap-3 border-t border-white/10 py-10 sm:grid-cols-3">
          {benefits.map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
              <div className="grid h-10 w-10 place-items-center rounded-xl border border-blue-300/20 bg-blue-400/10 text-blue-200"><Icon className="h-5 w-5" /></div>
              <h2 className="mt-4 font-semibold">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-400">{text}</p>
            </article>
          ))}
        </section>

        <section id="how-it-works" className="border-t border-white/10 py-12">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-300">Simple subscription flow</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">How managed VPS works</h2>
            <p className="mt-3 text-sm leading-6 text-slate-400">Submit an order request first. MOPSENTRY reviews supplier availability and confirms the final price; payment and provisioning are arranged manually after confirmation.</p>
          </div>
          <div className="mt-7 grid gap-3 md:grid-cols-3">
            {steps.map((step) => (
              <article key={step.number} className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
                <p className="text-sm font-bold text-cyan-300">{step.number}</p>
                <h3 className="mt-3 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{step.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mb-10 rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-200"><ShieldCheck className="h-4 w-4" /> PAYMENT INTEGRATION IN PROGRESS</div>
          <p className="mt-2 text-sm leading-6 text-slate-300">VPS order requests are open, but the payment system is not yet available. You can still submit an order. MOPSENTRY will contact you to arrange payment manually after confirming supplier availability and final pricing. No payment is collected and no immediate provisioning is promised.</p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-400">
            <span className="inline-flex items-center gap-2"><CreditCard className="h-4 w-4" /> Card payments planned</span>
            <span className="inline-flex items-center gap-2"><Zap className="h-4 w-4" /> Bank / EFT payments planned</span>
            <span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4" /> Order confirmation by MOPSENTRY</span>
          </div>
          <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.04] p-4">
            <p className="text-sm font-bold text-white">CONTACT MOPSENTRY</p>
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <a className="inline-flex items-center gap-2 text-cyan-200 hover:text-white" href="https://wa.me/27732661557" target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> 073 266 1557</a>
              <a className="inline-flex items-center gap-2 text-cyan-200 hover:text-white" href="mailto:thabopopane2@gmail.com"><Mail className="h-4 w-4" /> thabopopane2@gmail.com</a>
              <a className="inline-flex items-center gap-2 text-cyan-200 hover:text-white" href="tel:+27732661557"><Phone className="h-4 w-4" /> Call</a>
            </div>
          </div>
        </section>

        <footer className="flex flex-col gap-2 border-t border-white/10 py-5 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} MOPSENTRY</span>
          <span>Trading involves risk. VPS hosting does not guarantee trading performance.</span>
        </footer>
      </div>
    </main>
  );
}
