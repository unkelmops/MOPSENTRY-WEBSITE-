import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { apiGetUser, apiRequest } from "@/lib/mopsentry-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  vps_entitled: number;
  app_access_enabled: number;
};

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({ meta: [{ title: "Account administration — MOPSENTRY" }] }),
  component: AdminPage,
});

function AdminPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [owner, setOwner] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadUsers() {
    const result = await apiRequest<{ users: AdminUser[] }>("/api/admin/users");
    setUsers(result.users ?? []);
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      const user = await apiGetUser();
      if (!active) return;
      if (!user) {
        await navigate({ to: "/auth", replace: true });
        return;
      }
      setEmail(user.email);
      try {
        const profile = await apiRequest<{ role: string }>("/api/profile");
        if (!active) return;
        const isOwner = profile.role === "owner";
        setOwner(isOwner);
        if (isOwner) await loadUsers();
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Could not load account permissions.");
      }
    })();
    return () => { active = false; };
  }, [navigate]);

  async function activateOwner(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/admin/bootstrap", { method: "POST", body: JSON.stringify({ code: code.trim() }) });
      setOwner(true); setCode("");
      await loadUsers();
      setNotice("Owner access activated. You can now manage App Access.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Owner activation failed.");
    } finally { setBusy(false); }
  }

  async function toggleAccess(user: AdminUser) {
    if (busy || user.role === "owner") return;
    const enabled = Number(user.app_access_enabled) !== 1;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/admin/access", { method: "PATCH", body: JSON.stringify({ user_id: user.id, enabled }) });
      setUsers(rows => rows.map(row => row.id === user.id ? { ...row, app_access_enabled: enabled ? 1 : 0 } : row));
      setNotice(`App Access ${enabled ? "enabled" : "revoked"} for ${user.email}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update App Access.");
    } finally { setBusy(false); }
  }

  return (
    <main className="min-h-screen bg-[#070b14] px-5 py-10 text-white">
      <div className="mx-auto max-w-3xl">
        <Link to="/dashboard" className="text-xs font-bold tracking-widest text-cyan-300 hover:text-white">← BACK TO MOPSENTRY</Link>
        <p className="mt-8 text-[10px] font-black tracking-[0.25em] text-cyan-300">MOPSENTRY · ACCESS CONTROL</p>
        <h1 className="mt-2 text-3xl font-black">Account administration</h1>
        <p className="mt-2 text-sm text-slate-400">Signed in as {email || "…"}</p>

        {!owner ? (
          <form onSubmit={activateOwner} className="mt-8 space-y-4 rounded-2xl border border-blue-400/20 bg-[#0b1220] p-6">
            <h2 className="text-lg font-bold">Activate the first owner account</h2>
            <p className="text-sm leading-6 text-slate-400">This one-time setup is available only in the isolated staging environment. Enter the private owner setup code supplied by MOPSENTRY.</p>
            <Input type="password" value={code} onChange={e => setCode(e.target.value)} placeholder="Private owner setup code" autoComplete="off" disabled={busy}/>
            <Button type="submit" disabled={busy || !code.trim()}>{busy ? "Activating…" : "Activate owner access"}</Button>
          </form>
        ) : (
          <section className="mt-8 rounded-2xl border border-blue-400/20 bg-[#0b1220] p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Registered accounts</h2>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void loadUsers()}>Refresh</Button>
            </div>
            <p className="mt-2 text-sm text-slate-400">Grant or revoke App Access. Owner accounts remain protected.</p>
            <div className="mt-5 divide-y divide-white/10">
              {users.map(user => {
                const enabled = Number(user.app_access_enabled) === 1;
                return (
                  <div key={user.id} className="flex items-center justify-between gap-4 py-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{user.name || user.email}</p>
                      <p className="truncate text-xs text-slate-400">{user.email}</p>
                      <p className={`mt-1 text-[10px] font-black tracking-wider ${enabled ? "text-emerald-300" : "text-amber-300"}`}>{user.role === "owner" ? "OWNER" : enabled ? "APP ACCESS ENABLED" : "APP ACCESS DISABLED"}</p>
                    </div>
                    <Button size="sm" variant={enabled ? "outline" : "default"} disabled={busy || user.role === "owner"} onClick={() => void toggleAccess(user)}>
                      {user.role === "owner" ? "Owner" : enabled ? "Revoke" : "Grant"}
                    </Button>
                  </div>
                );
              })}
              {users.length === 0 ? <p className="py-5 text-sm text-slate-400">No registered accounts yet.</p> : null}
            </div>
          </section>
        )}
        {notice ? <p role="status" className="mt-5 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4 text-sm text-emerald-200">{notice}</p> : null}
        {error ? <p role="alert" className="mt-5 rounded-xl border border-rose-400/20 bg-rose-400/5 p-4 text-sm text-rose-200">{error}</p> : null}
      </div>
    </main>
  );
}
