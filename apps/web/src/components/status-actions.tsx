"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FIELD_LIMITS, healthResponseSchema } from "@repo/shared";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  Search,
} from "lucide-react";
import { LoadingSpinner } from "@/components/loading-spinner";
import { API_BASE_URL } from "@/lib/api";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";

interface StatusBackButtonProps {
  fallbackHref?: string;
  label?: string;
}

export function StatusBackButton({
  fallbackHref = "/",
  label,
}: StatusBackButtonProps) {
  const router = useRouter();
  const { dict } = useI18n();
  const resolvedLabel = label ?? dict.common.back;

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(fallbackHref);
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-[0.99] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:hover:bg-[#334155]/60 dark:focus-visible:ring-offset-[#1E293B]"
    >
      <ArrowLeft className="h-4 w-4" />
      {resolvedLabel}
    </button>
  );
}

interface StatusQuickSearchProps {
  placeholder?: string;
}

export function StatusQuickSearch({
  placeholder,
}: StatusQuickSearchProps) {
  const router = useRouter();
  const { dict } = useI18n();
  const [query, setQuery] = useState("");
  const resolvedPlaceholder = placeholder ?? dict.home.searchPlaceholder;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/?q=${encodeURIComponent(trimmed)}` : "/");
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6">
      <label htmlFor="status-quick-search" className="sr-only">
        Search vehicles on MotorBay
      </label>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
          <input
            id="status-quick-search"
            type="search"
            maxLength={FIELD_LIMITS.searchQuery.max}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={resolvedPlaceholder}
            className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pr-3.5 pl-10 text-sm text-[#0F172A] placeholder-[#94A3B8] transition focus:border-[#2563EB] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:border-[#334155] dark:bg-[#0B1120] dark:text-white dark:placeholder-[#64748B]"
          />
        </div>
        <button
          type="submit"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-[0.99] dark:bg-[#334155] dark:hover:bg-[#475569] dark:focus-visible:ring-offset-[#1E293B]"
        >
          <Search className="h-4 w-4" />
          {dict.home.searchButton}
        </button>
      </div>
    </form>
  );
}

type CheckState = "idle" | "checking" | "online" | "unavailable";

export function ServiceStatusRetry() {
  const router = useRouter();
  const [checkState, setCheckState] = useState<CheckState>("idle");
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  async function handleRetryCheck() {
    setCheckState("checking");
    try {
      const response = await fetch(`${API_BASE_URL}/api/health`, {
        cache: "no-store",
      });
      const nowLabel = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setLastCheckedAt(nowLabel);

      if (response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const parsed = healthResponseSchema.safeParse(payload);
        if (!parsed.success || parsed.data.status === "ok" || response.ok) {
          setCheckState("online");
          notify.success("MotorBay services are back online.");
          router.push("/");
          return;
        }
      }

      setCheckState("unavailable");
      notify.info(
        "Services are still temporarily unavailable. Please try again shortly.",
      );
    } catch {
      const nowLabel = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setLastCheckedAt(nowLabel);
      setCheckState("unavailable");
      notify.info(
        "Services are still temporarily unavailable. Please try again shortly.",
      );
    }
  }

  return (
    <div className="mt-6 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#334155] dark:bg-[#0B1120]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {checkState === "online" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-xs font-semibold text-[#059669] dark:text-[#34D399]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                API Online
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B]/15 px-2.5 py-0.5 text-xs font-semibold text-[#B45309] dark:text-[#FBBF24]">
                <Activity className="h-3.5 w-3.5" />
                {checkState === "checking"
                  ? "Checking status..."
                  : "Standby / Maintenance"}
              </span>
            )}
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            {lastCheckedAt
              ? `Last checked at ${lastCheckedAt}`
              : "Check live API availability before returning."}
          </p>
        </div>

        <button
          type="button"
          disabled={checkState === "checking"}
          onClick={() => void handleRetryCheck()}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-[#D97706] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-offset-[#0B1120]"
        >
          {checkState === "checking" ? (
            <LoadingSpinner size="xs" srLabel="Checking service status" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          {checkState === "checking" ? "Checking..." : "Check Service Status"}
        </button>
      </div>
    </div>
  );
}
