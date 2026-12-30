"use client";

import { useEffect } from "react";
import { AlertTriangle, CarFront, Home, RefreshCw } from "lucide-react";
import "./globals.css";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error("Global error boundary caught:", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F8FAFC] font-sans text-[#0F172A] antialiased dark:bg-[#0B1120] dark:text-[#F8FAFC]">
        <div className="flex min-h-screen flex-col">
          <header className="border-b border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#0B1120]">
            <div className="mx-auto flex h-16 max-w-5xl items-center px-4 sm:px-6 lg:px-8">
              <a
                href="/"
                className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm">
                  <CarFront className="h-5 w-5" />
                </span>
                <span className="text-xl font-extrabold tracking-tight">
                  Motor<span className="text-[#2563EB]">Bay</span>
                </span>
              </a>
            </div>
          </header>

          <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-12 sm:px-6">
            <div className="w-full rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-7 shadow-xs sm:p-9 dark:border-[#334155] dark:bg-[#1E293B]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-700 dark:border-rose-400/25 dark:bg-rose-950/40 dark:text-rose-400">
                HTTP 500 · Critical Error
              </span>

              <div className="mt-5 flex items-center gap-4">
                <div
                  aria-hidden="true"
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-rose-500/20 bg-rose-50 text-rose-600 dark:border-rose-400/20 dark:bg-rose-950/40 dark:text-rose-400"
                >
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <p className="text-6xl leading-none font-extrabold tracking-tight tabular-nums text-[#0F172A] sm:text-7xl dark:text-white">
                  500
                </p>
              </div>

              <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl dark:text-white">
                MotorBay ran into a critical error
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#475569] sm:text-base dark:text-[#CBD5E1]">
                The application shell failed to load properly. Reload the page
                to recover your session, or return directly to the home page.
              </p>

              {error.digest && (
                <div className="mt-5 inline-flex items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 font-mono text-xs text-[#475569] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#94A3B8]">
                  Reference ID: {error.digest}
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => reset()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-[0.99] dark:focus-visible:ring-offset-[#1E293B]"
                >
                  <RefreshCw className="h-4 w-4" />
                  Reload Application
                </button>
                <a
                  href="/"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-[0.99] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:hover:bg-[#334155]/60 dark:focus-visible:ring-offset-[#1E293B]"
                >
                  <Home className="h-4 w-4" />
                  Return to Home
                </a>
              </div>
            </div>
          </main>
        </div>
      </body>
    </html>
  );
}
