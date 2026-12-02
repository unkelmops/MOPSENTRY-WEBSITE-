import { createFileRoute } from "@tanstack/react-router";
const API = "https://mopsentry-api.mopsentry-api.workers.dev";
export const Route = createFileRoute("/api/public/fundamental-history")({
  server: {
    handlers: {
      GET: async () => {
        const upstream = await fetch(API + "/functions/v1/mopsentry-fundamental-history", { method: "POST", headers: { "Accept": "application/json" } });
        return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": upstream.headers.get("Content-Type") || "application/json", "Cache-Control": "private, max-age=60" } });
      },
    },
  },
});
