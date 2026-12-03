const API_BASE = (import.meta.env["VITE_MOPSENTRY_API_URL"] as string | undefined)?.replace(/\/$/, "") || "https://mopsentry-api.mopsentry-api.workers.dev";
const TOKEN_KEY = "mopsentry-api-token";
export type MopsentryUser = { id: string; name: string; email: string; emailVerified: boolean };
type ApiError = { error?: string; message?: string };
export function getApiToken() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } }
export function setApiToken(token: string | null) { try { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); } catch { throw new Error("Browser storage is unavailable. Enable site storage and try again."); } }
export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers); headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const token = getApiToken(); if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers, cache: "no-store" });
  const payload = await response.json().catch(() => ({})) as T & ApiError;
  if (!response.ok) { if (response.status === 401 && path !== "/api/auth/login" && path !== "/api/auth/register") setApiToken(null); throw new Error(payload.message || payload.error || `MOPSENTRY API error (${response.status})`); }
  return payload;
}
export async function apiSignIn(email: string, password: string) { const result = await apiRequest<{ token: string; user: MopsentryUser }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }); setApiToken(result.token); return result.user; }
export async function apiSignUp(name: string, email: string, password: string) { const result = await apiRequest<{ token: string; user: MopsentryUser }>("/api/auth/register", { method: "POST", body: JSON.stringify({ name, email, password }) }); setApiToken(result.token); return result.user; }
export async function apiGetUser() { if (!getApiToken()) return null; try { return (await apiRequest<{ user: MopsentryUser }>("/api/auth/me")).user; } catch { return null; } }
export async function apiSignOut() { try { await apiRequest("/api/auth/logout", { method: "POST" }); } catch { /* Always clear the local session, even if the server session has expired or is unreachable. */ } finally { setApiToken(null); } }
export function hasApiSession() { return Boolean(getApiToken()); }

export async function apiResetPassword(email: string, token: string, password: string) {
  return apiRequest<{ ok: boolean; message?: string }>("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ email, token, password }),
  });
}

export async function apiRequestPasswordReset(email: string) {
  return apiRequest<{ ok: boolean; message?: string }>("/api/auth/request-password-reset", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}
