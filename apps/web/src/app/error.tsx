"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CarFront,
  RefreshCw,
  Wrench,
} from "lucide-react";
import { StatusPage } from "@/components/status-page";
import { ApiClientError } from "@/lib/api";
import { useI18n } from "@/providers/auth-provider";

interface ErrorBoundaryPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorBoundaryPage({
  error,
  reset,
}: ErrorBoundaryPageProps) {
  const { dict } = useI18n();
  useEffect(() => {
    console.error("Route error boundary caught:", error);
  }, [error]);

  const isServiceUnavailable =
    error instanceof ApiClientError && error.status === 503;

  return (
    <StatusPage
      code={isServiceUnavailable ? "503" : "500"}
      tone={isServiceUnavailable ? "amber" : "rose"}
      badge={
        isServiceUnavailable
          ? dict.status.maintenance.badge
          : dict.status.error.badge
      }
      title={
        isServiceUnavailable
          ? dict.status.maintenance.title
          : dict.status.error.title
      }
      description={
        isServiceUnavailable
          ? dict.status.maintenance.description
          : dict.status.error.description
      }
      icon={
        isServiceUnavailable ? (
          <Wrench className="h-6 w-6" />
        ) : (
          <AlertTriangle className="h-6 w-6" />
        )
      }
      primaryAction={
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-[0.99] dark:focus-visible:ring-offset-[#1E293B]"
        >
          <RefreshCw className="h-4 w-4" />
          {dict.status.retry}
        </button>
      }
      secondaryAction={
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-[0.99] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:hover:bg-[#334155]/60 dark:focus-visible:ring-offset-[#1E293B]"
        >
          <CarFront className="h-4 w-4" />
          {dict.status.backHome}
        </Link>
      }
      quickLinks={[
        {
          href: "/",
          label: dict.status.browseCarsLabel,
          description: dict.status.browseCarsDesc,
          icon: <CarFront className="h-4 w-4" />,
        },
        {
          href: "/dealerships",
          label: dict.status.dealershipsLabel,
          description: dict.status.dealershipsDesc,
          icon: <Building2 className="h-4 w-4" />,
        },
        {
          href: "/maintenance",
          label: dict.status.health.title,
          description: dict.status.maintenance.description,
          icon: <Wrench className="h-4 w-4" />,
        },
      ]}
    >
      {error.digest && (
        <div className="mt-5 inline-flex items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 font-mono text-xs text-[#475569] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#94A3B8]">
          Reference ID: {error.digest}
        </div>
      )}
    </StatusPage>
  );
}
