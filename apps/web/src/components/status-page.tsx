"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useI18n } from "@/providers/auth-provider";

export type StatusTone = "blue" | "amber" | "rose";

export interface StatusQuickLink {
  href: string;
  label: string;
  description: string;
  icon: ReactNode;
}

interface StatusPageProps {
  code: string;
  tone: StatusTone;
  badge: string;
  title: string;
  description: string;
  icon: ReactNode;
  primaryAction: ReactNode;
  secondaryAction?: ReactNode;
  linksHeading?: string;
  linksDescription?: string;
  quickLinks?: StatusQuickLink[];
  children?: ReactNode;
}

const TONE_STYLES: Record<
  StatusTone,
  {
    pill: string;
    iconBox: string;
    codeText: string;
  }
> = {
  blue: {
    pill: "border-[#2563EB]/20 bg-[#2563EB]/10 text-[#2563EB] dark:border-[#60A5FA]/25 dark:bg-[#2563EB]/20 dark:text-[#60A5FA]",
    iconBox:
      "border-[#2563EB]/20 bg-[#EFF6FF] text-[#2563EB] dark:border-[#60A5FA]/20 dark:bg-[#2563EB]/15 dark:text-[#60A5FA]",
    codeText: "text-[#0F172A] dark:text-white",
  },
  amber: {
    pill: "border-[#F59E0B]/25 bg-[#F59E0B]/15 text-[#B45309] dark:border-[#FBBF24]/25 dark:bg-[#F59E0B]/15 dark:text-[#FBBF24]",
    iconBox:
      "border-[#F59E0B]/25 bg-[#FFFBEB] text-[#B45309] dark:border-[#FBBF24]/25 dark:bg-[#F59E0B]/15 dark:text-[#FBBF24]",
    codeText: "text-[#0F172A] dark:text-white",
  },
  rose: {
    pill: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:border-rose-400/25 dark:bg-rose-950/40 dark:text-rose-400",
    iconBox:
      "border-rose-500/20 bg-rose-50 text-rose-600 dark:border-rose-400/20 dark:bg-rose-950/40 dark:text-rose-400",
    codeText: "text-[#0F172A] dark:text-white",
  },
};

export function StatusPage({
  code,
  tone,
  badge,
  title,
  description,
  icon,
  primaryAction,
  secondaryAction,
  linksHeading,
  linksDescription,
  quickLinks = [],
  children,
}: StatusPageProps) {
  const { dict } = useI18n();
  const toneClass = TONE_STYLES[tone];
  const resolvedHeading = linksHeading ?? dict.status.quickDestinations;
  const resolvedDescription =
    linksDescription ?? dict.status.quickDestinationsDesc;

  return (
    <section className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-5xl items-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid w-full gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Main Status Panel */}
        <div
          className={`flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-7 shadow-xs sm:p-9 dark:border-[#334155] dark:bg-[#1E293B] ${
            quickLinks.length > 0 ? "lg:col-span-7" : "lg:col-span-12"
          }`}
        >
          <div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${toneClass.pill}`}
            >
              HTTP {code} · {badge}
            </span>

            <div className="mt-5 flex items-center gap-4">
              <div
                aria-hidden="true"
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${toneClass.iconBox}`}
              >
                {icon}
              </div>
              <p
                className={`font-display text-6xl leading-none font-extrabold tracking-tight tabular-nums sm:text-7xl ${toneClass.codeText}`}
              >
                {code}
              </p>
            </div>

            <h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl dark:text-white">
              {title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#475569] sm:text-base dark:text-[#CBD5E1]">
              {description}
            </p>

            {children}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {primaryAction}
            {secondaryAction}
          </div>
        </div>

        {/* Companion Destinations Panel */}
        {quickLinks.length > 0 && (
          <aside className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-xs sm:p-7 dark:border-[#334155] dark:bg-[#1E293B] lg:col-span-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                {resolvedHeading}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                {resolvedDescription}
              </p>

              <nav
                aria-label={resolvedHeading}
                className="mt-5 flex flex-col gap-3"
              >
                {quickLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex min-h-[44px] items-center gap-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 transition hover:-translate-y-0.5 hover:border-[#2563EB]/40 hover:bg-[#EFF6FF]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:border-[#334155] dark:bg-[#0B1120] dark:hover:border-[#60A5FA]/40 dark:hover:bg-[#1E293B]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[#2563EB] transition group-hover:border-[#2563EB]/30 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#60A5FA]">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-[#0F172A] dark:text-white">
                        {item.label}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {item.description}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA]" />
                  </Link>
                ))}
              </nav>
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
