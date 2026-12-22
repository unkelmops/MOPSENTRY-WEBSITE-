import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-picker";
import { SignalsBackdrop } from "@/components/signals-backdrop";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "MOPSENTRY EA — Forex Trading Robot" },
      { name: "description", content: "Monitor and control your forex trading robot from your phone." },
      { property: "og:title", content: "MOPSENTRY EA — Forex Trading Robot" },
      { property: "og:description", content: "Monitor and control your forex trading robot from your phone." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
          ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", type: "image/png", href: `${import.meta.env.BASE_URL}favicon.png` },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Space+Grotesk:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <ThemeProvider>
        <div className="relative isolate min-h-screen">
          <SignalsBackdrop />
          <div
            role="status"
            aria-label="Website maintenance notice"
            className="relative z-20 overflow-hidden border-b border-cyan-300/15 bg-[#071526] py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-100/90 sm:text-[11px]"
          >
            <div className="mopsentry-maintenance-marquee flex w-max whitespace-nowrap">
              <span className="px-8">MOPSENTRY NOTICE: Our website is undergoing scheduled maintenance today. Some features may be temporarily unavailable. Thank you for your patience.</span>
              <span aria-hidden="true" className="px-8">MOPSENTRY NOTICE: Our website is undergoing scheduled maintenance today. Some features may be temporarily unavailable. Thank you for your patience.</span>
            </div>
          </div>
          <style>{`
            @keyframes mopsentry-maintenance-scroll {
              from { transform: translateX(0); }
              to { transform: translateX(-50%); }
            }
            .mopsentry-maintenance-marquee {
              animation: mopsentry-maintenance-scroll 28s linear infinite;
            }
            @media (prefers-reduced-motion: reduce) {
              .mopsentry-maintenance-marquee { animation: none; }
            }
          `}</style>
          <div className="relative z-10 min-h-screen"><Outlet /></div>
          <Toaster />
        </div>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
