import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, CheckCircle2, Server, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { apiGetUser, apiRequest } from "@/lib/mopsentry-api";
import logo from "@/assets/logo-mopsentry-a-clean.png";

export const Route = createFileRoute("/vps-order")({
  head: () => ({ meta: [{ title: "VPS Order Request — MOPSENTRY" }, { name: "description", content: "Review and submit your MOPSENTRY managed VPS order request." }] }),
  component: VpsOrderPage,
});

const plans = {
  starter: { name: "STARTER", monthly: 189, accounts: 1, spec: "1 vCPU · 1 GB RAM · 30 GB NVMe", fit: "For one light MT5 setup. Quarterly billing only." },
  pro: { name: "PRO", monthly: 249, accounts: 3, spec: "2 vCPU · 2 GB DDR4 RAM · 40 GB NVMe", fit: "For two to three MT5 terminals with unlimited bandwidth." },
  turbo: { name: "TURBO", monthly: 329, accounts: 3, spec: "2 vCPU · 3 GB RAM · 50 GB NVMe", fit: "For up to three MT5 terminals, 50 GB NVMe storage and unlimited bandwidth." },
  boost: { name: "BOOST", monthly: 419, accounts: 5, spec: "4 vCPU · 6 GB RAM · 80 GB NVMe", fit: "For up to five accounts with more processing headroom." },
  super: { name: "SUPER", monthly: 729, accounts: 8, spec: "4 vCPU · 12 GB RAM · 150 GB NVMe", fit: "For up to eight accounts and demanding multi-account workloads." },
} as const;
type PlanCode = keyof typeof plans;
type Term = 1 | 3 | 6 | 12;

function VpsOrderPage() {
  const [planCode, setPlanCode] = useState<PlanCode>("starter");
  const [term, setTerm] = useState<Term>(3);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [stage, setStage] = useState<"details" | "review" | "success">("details");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const plan = plans[planCode];
  const total = useMemo(() => plan.monthly * term, [plan.monthly, term]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("package")?.toLowerCase() as PlanCode | undefined;
    const requestedTerm = Number(params.get("term"));
    if (requested && Object.hasOwn(plans, requested)) setPlanCode(requested);
    if ([1, 3, 6, 12].includes(requestedTerm)) setTerm(requested === "starter" && requestedTerm === 1 ? 3 : requestedTerm as Term);
    void apiGetUser().then(user => {
      setSignedIn(Boolean(user));
      setReady(true);
    }).catch(() => setReady(true));
  }, []);

  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const result = await apiRequest<{ success: boolean; order: { order_reference: string } }>("/api/vps/orders", {
        method: "POST",
        body: JSON.stringify({ packageCode: planCode, termMonths: term, customerName: name, customerPhone: phone, customerNotes: notes }),
      });
      if (!result?.success || !result.order?.order_reference) throw new Error("The request could not be confirmed. Please try again.");
      setReference(result.order.order_reference);
      setStage("success");
      const message = [
        "Hi MOPSENTRY, I have submitted a VPS order request.",
        "",
        `Order number: ${result.order.order_reference}`,
        `Name: ${name}`,
        `Customer WhatsApp: ${phone}`,
        `Package: ${plan.name}`,
        `Billing term: ${term} month${term === 1 ? "" : "s"}`,
        `Monthly price: R${plan.monthly.toLocaleString("en-ZA")}`,
        `Provisional total: R${total.toLocaleString("en-ZA")}`,
        notes.trim() ? `Additional notes: ${notes.trim()}` : "",
      ].filter(Boolean).join("\\n");
      const whatsappUrl = `https://wa.me/27732661557?text=${encodeURIComponent(message)}`;
      window.location.assign(whatsappUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to submit your VPS request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#070b14] text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(37,99,235,0.2),transparent_42%)]" />
      <div className="relative mx-auto flex min-h-screen w-full max-w-3xl flex-col px-5 py-7 sm:px-8">
        <header className="flex items-center justify-between gap-4">
          <Link to="/vps" aria-label="Back to VPS packages"><img src={logo} alt="MOPSENTRY" className="h-9 w-auto" /></Link>
          <Button asChild size="sm" variant="outline" className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"><Link to="/vps"><ArrowLeft className="mr-2 h-4 w-4" /> VPS packages</Link></Button>
        </header>
        <div className="mt-12">
          <p className="text-xs font-black uppercase tracking-[0.22em] text-cyan-300">MOPSENTRY · ORDER REQUEST</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">{stage === "success" ? "Request received." : "Let's set up your VPS."}</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">{stage === "success" ? "Your request has been saved. Our team will review availability and contact you about the next steps." : "This is a dedicated order page, so you can review every detail without a pop-up getting in the way."}</p>
          <div className="mt-7 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <span className={stage !== "success" ? "text-cyan-200" : "text-emerald-300"}>01 · Package</span><span className="h-px flex-1 bg-white/10" /><span className={stage === "review" ? "text-cyan-200" : "text-slate-600"}>02 · Review</span><span className="h-px flex-1 bg-white/10" /><span className={stage === "success" ? "text-emerald-300" : "text-slate-600"}>03 · Submitted</span>
          </div>
        </div>
        {!ready ? <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.04] p-6 text-sm text-slate-400">Checking your MOPSENTRY session…</div> : !signedIn ? <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-6"><p className="font-semibold">Sign in to continue</p><p className="mt-2 text-sm text-slate-400">Your VPS request is linked to your MOPSENTRY account.</p><Button asChild className="mt-5 bg-blue-500 text-white hover:bg-blue-400"><Link to="/auth">SIGN IN <ArrowRight className="ml-2 h-4 w-4" /></Link></Button></div> : stage === "success" ? (
          <section className="mt-8 rounded-2xl border border-emerald-300/25 bg-emerald-300/[0.06] p-6">
            <CheckCircle2 className="h-8 w-8 text-emerald-300" /><p className="mt-4 text-xs font-black tracking-wider text-emerald-200">ORDER REQUEST SAVED</p><p className="mt-2 text-2xl font-black">{reference}</p><p className="mt-3 text-sm leading-6 text-slate-300">No payment has been collected. MOPSENTRY will confirm supplier availability and final pricing before arranging payment and provisioning.</p><a href={`https://wa.me/27732661557?text=${encodeURIComponent(`Hi MOPSENTRY, my VPS order number is ${reference}. Please assist with the next steps.`)}`} target="_blank" rel="noreferrer" className="mt-6 inline-flex rounded-lg border border-emerald-200/20 px-4 py-2 text-sm font-bold text-emerald-100 hover:bg-emerald-200/10">OPEN WHATSAPP</a><Button asChild className="ml-3 mt-6 bg-blue-500 text-white hover:bg-blue-400"><Link to="/vps">BACK TO VPS</Link></Button>
          </section>
        ) : (
          <section className="mt-8 rounded-2xl border border-cyan-300/20 bg-[#0b1422]/90 p-5 shadow-2xl sm:p-7">
            <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200"><Server className="h-5 w-5" /></div><div><p className="text-xs font-bold uppercase tracking-wider text-cyan-200">Selected package</p><h2 className="text-xl font-black">{plan.name} · R{plan.monthly.toLocaleString("en-ZA")} / month</h2></div></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {([1, 3, 6, 12] as const).filter(value => planCode !== "starter" || value !== 1).map(value => <button type="button" key={value} onClick={() => setTerm(value)} className={`rounded-xl border px-3 py-3 text-sm font-bold transition ${term === value ? "border-cyan-300/50 bg-cyan-300/10 text-cyan-100" : "border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/[0.07]"}`}>{value === 1 ? "PAY MONTHLY" : value === 12 ? "12 MONTHS" : `${value} MONTHS`}</button>)}
            </div>
            <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.035] p-4">
              <div className="flex items-center justify-between gap-3"><span className="text-sm font-bold">{plan.accounts} MT5 account{plan.accounts === 1 ? "" : "s"}</span><span className="text-xs text-cyan-200">{plan.spec}</span></div><p className="mt-2 text-xs text-slate-400">{plan.fit}</p><div className="mt-4 flex items-end justify-between border-t border-white/10 pt-4"><span className="text-sm text-slate-400">{planCode === "starter" ? "Quarterly total" : `Provisional ${term === 1 ? "monthly" : `${term}-month`} total`}</span><strong className="text-2xl">R{total.toLocaleString("en-ZA")}</strong></div>
            </div>
            {stage === "details" ? <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setError(""); setStage("review"); }} className="mt-5 grid gap-4">
              <label className="text-xs font-semibold text-slate-300">Full name<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Your full name" className="mt-2 w-full rounded-xl border border-white/15 bg-[#070b14] px-4 py-3 text-sm text-white outline-none focus:border-cyan-300" /></label>
              <label className="text-xs font-semibold text-slate-300">Phone / WhatsApp<input required maxLength={30} value={phone} onChange={e => setPhone(e.target.value)} placeholder="e.g. 073 000 0000" className="mt-2 w-full rounded-xl border border-white/15 bg-[#070b14] px-4 py-3 text-sm text-white outline-none focus:border-cyan-300" /></label>
              <label className="text-xs font-semibold text-slate-300">Additional notes · optional<textarea maxLength={500} value={notes} onChange={e => setNotes(e.target.value)} rows={4} placeholder="Anything we should know?" className="mt-2 w-full rounded-xl border border-white/15 bg-[#070b14] px-4 py-3 text-sm text-white outline-none focus:border-cyan-300" /></label>
              <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-4"><div className="flex items-center gap-2 text-xs font-bold text-amber-200"><ShieldCheck className="h-4 w-4" /> REQUEST ONLY · NO PAYMENT</div><p className="mt-2 text-xs leading-5 text-slate-300">MOPSENTRY will confirm supplier availability and the final price before arranging payment. Submitting this request does not charge you or automatically provision a VPS.</p></div>
              {error ? <p role="alert" className="text-sm text-rose-200">{error}</p> : null}
              <div className="flex flex-wrap gap-3"><Button type="submit" className="bg-blue-500 text-white hover:bg-blue-400">REVIEW REQUEST <ArrowRight className="ml-2 h-4 w-4" /></Button><Button asChild type="button" variant="outline" className="border-white/15 bg-white/5 text-white"><Link to="/vps">CANCEL</Link></Button></div>
            </form> : (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-white/10 bg-white/[0.035] p-4"><p className="text-xs font-bold uppercase tracking-wider text-cyan-200">Review details</p><div className="mt-3 flex justify-between gap-4 text-sm"><span className="text-slate-400">Customer</span><strong>{name}</strong></div><div className="mt-2 flex justify-between gap-4 text-sm"><span className="text-slate-400">Phone</span><strong>{phone}</strong></div>{notes.trim() ? <p className="mt-3 text-sm text-slate-300">{notes}</p> : null}</div>
                {error ? <p role="alert" className="text-sm text-rose-200">{error}</p> : null}
                <div className="flex flex-wrap gap-3"><Button type="button" variant="outline" onClick={() => setStage("details")} className="border-white/15 bg-white/5 text-white">BACK TO EDIT</Button><Button type="button" disabled={submitting} onClick={submit} className="bg-blue-500 text-white hover:bg-blue-400">{submitting ? "SENDING…" : "CONFIRM REQUEST"}</Button></div>
              </div>
            )}
          </section>
        )}
        <footer className="mt-auto border-t border-white/10 pt-6 text-[11px] text-slate-500">© {new Date().getFullYear()} MOPSENTRY · VPS hosting does not guarantee trading performance.</footer>
      </div>
    </main>
  );
}
