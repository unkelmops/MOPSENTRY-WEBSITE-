import { createFileRoute } from "@tanstack/react-router";
const API = "https://mopsentry-api.mopsentry-api.workers.dev";
export const Route = createFileRoute("/api/public/ea-checkin")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const upstream = await fetch(API + "/functions/v1/mopsentry-ea-checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: await request.text(),
        });
        return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": upstream.headers.get("Content-Type") || "application/json", "Cache-Control": "no-store" } });
      },
    },
  },
});
