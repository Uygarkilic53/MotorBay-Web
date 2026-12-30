"use client";

import { useCallback, useEffect, useState } from "react";
import { healthResponseSchema, type HealthResponse } from "@repo/shared";
import { LoadingSpinner } from "@/components/loading-spinner";
import { useI18n } from "@/providers/auth-provider";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type FetchState =
  | { status: "loading" }
  | { status: "success"; data: HealthResponse }
  | { status: "error"; message: string };

export function HealthStatus() {
  const { dict } = useI18n();
  const [state, setState] = useState<FetchState>({ status: "loading" });

  const checkHealth = useCallback(async () => {
    setState({ status: "loading" });

    try {
      const response = await fetch(`${API_BASE_URL}/api/health`, {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const json: unknown = await response.json();
      const parsed = healthResponseSchema.safeParse(json);

      if (!parsed.success) {
        throw new Error("Received unexpected health response payload.");
      }

      setState({ status: "success", data: parsed.data });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Failed to reach API server.";
      setState({ status: "error", message });
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">
            {dict.status.health.title}
          </h2>
          <p className="mt-1 font-mono text-xs text-slate-400">
            GET {API_BASE_URL}/api/health
          </p>
        </div>
        <button
          type="button"
          onClick={() => void checkHealth()}
          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
        >
          {dict.common.retry}
        </button>
      </div>

      <div className="mt-5">
        {state.status === "loading" && (
          <LoadingSpinner
            size="sm"
            label={dict.status.health.checking}
            className="text-slate-300"
          />
        )}

        {state.status === "error" && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-950/40 p-4 text-sm text-rose-200">
            <p className="font-medium">{dict.status.health.unreachable}</p>
            <p className="mt-1 font-mono text-xs text-rose-300">
              {state.message}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Start the API workspace with{" "}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                npm run dev:api
              </code>
              .
            </p>
          </div>
        )}

        {state.status === "success" && (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-xs uppercase tracking-wider text-slate-400">
                {dict.status.health.apiLabel}
              </p>
              <p className="mt-1 flex items-center gap-2 font-mono text-sm font-semibold text-emerald-400">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
                {state.data.status === "ok"
                  ? dict.status.health.ok
                  : dict.status.health.degraded}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-xs uppercase tracking-wider text-slate-400">
                {dict.status.health.redisLabel}
              </p>
              <p className="mt-1 font-mono text-sm text-slate-200">
                {state.data.services.redis === "connected"
                  ? dict.status.health.connected
                  : state.data.services.redis === "placeholder"
                    ? dict.status.health.placeholder
                    : dict.status.health.disconnected}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-xs uppercase tracking-wider text-slate-400">
                {dict.status.health.dbLabel}
              </p>
              <p className="mt-1 font-mono text-sm text-slate-200">
                {state.data.services.database === "connected"
                  ? dict.status.health.connected
                  : state.data.services.database === "placeholder"
                    ? dict.status.health.placeholder
                    : dict.status.health.disconnected}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 sm:col-span-3">
              <p className="text-xs uppercase tracking-wider text-slate-400">
                Timestamp
              </p>
              <p className="mt-1 font-mono text-xs text-slate-300">
                {state.data.timestamp}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
