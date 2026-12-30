"use client";

import { useState } from "react";
import Link from "next/link";
import type { AdminAuditLogDto } from "@repo/shared";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CarFront,
  Clock,
  CreditCard,
  Layers3,
  RefreshCw,
  Users,
  Wallet,
} from "lucide-react";
import {
  AuditActionBadge,
  formatRelativeTime,
} from "@/components/admin/admin-badges";
import { useAdminOverview } from "@/components/admin/admin-context";
import { LoadingSpinner } from "@/components/loading-spinner";
import { adminApi, ApiClientError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";

function summarizeAuditMetadata(entry: AdminAuditLogDto): string {
  const meta = entry.metadata;
  if (!meta) return `Target ID: ${entry.targetId.slice(0, 8)}`;

  const parts: string[] = [];
  if (typeof meta.title === "string") parts.push(meta.title);
  if (typeof meta.companyName === "string") parts.push(meta.companyName);
  if (typeof meta.name === "string") parts.push(meta.name);
  if (typeof meta.email === "string") parts.push(meta.email);
  if (typeof meta.rejectionReason === "string") {
    parts.push(`Reason: "${meta.rejectionReason}"`);
  }
  if (typeof meta.isFeatured === "boolean") {
    parts.push(meta.isFeatured ? "Marked Featured" : "Removed Featured");
  }
  if (typeof meta.provider === "string" && typeof meta.importedCount === "number") {
    parts.push(`Imported ${meta.importedCount} via ${meta.provider.toUpperCase()}`);
  }

  return parts.length > 0
    ? parts.join(" · ")
    : `Target ID: ${entry.targetId.slice(0, 8)}`;
}

export default function AdminOverviewPage() {
  const { dict } = useI18n();
  const { overview, isLoadingOverview, refreshOverview } = useAdminOverview();
  const [expandedLogs, setExpandedLogs] = useState<AdminAuditLogDto[] | null>(
    null,
  );
  const [loadingMoreLogs, setLoadingMoreLogs] = useState(false);

  async function handleLoadMoreLogs() {
    setLoadingMoreLogs(true);
    try {
      const res = await adminApi.auditLogs({ page: 1, limit: 30 });
      setExpandedLogs(res.items);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to load audit log history.",
      );
    } finally {
      setLoadingMoreLogs(false);
    }
  }

  const auditLogs = expandedLogs ?? overview?.recentAuditLogs ?? [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
            {dict.admin.consoleTitle}
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
            {dict.admin.overview.title}
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            {dict.admin.overview.subtitle}
          </p>
        </div>

        <button
          type="button"
          disabled={isLoadingOverview}
          onClick={() => {
            setExpandedLogs(null);
            void refreshOverview();
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:opacity-60 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:hover:bg-[#334155]"
        >
          {isLoadingOverview ? (
            <LoadingSpinner size="xs" srLabel={dict.common.loading} />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {dict.common.retry}
        </button>
      </div>

      {isLoadingOverview && !overview ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-8 dark:border-[#334155] dark:bg-[#1E293B]">
          <LoadingSpinner
            variant="section"
            label={dict.common.loading}
          />
        </div>
      ) : (
        <>
          {/* 5 KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Link
              href="/admin/listings?status=PENDING"
              className="group rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#F59E0B]/60 hover:shadow-md dark:border-[#334155] dark:bg-[#1E293B]"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Pending Listings
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F59E0B]/15 text-[#D97706] dark:text-[#FBBF24]">
                  <Clock className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                {overview?.pendingListings ?? 0}
              </p>
              <p className="mt-1 text-xs font-medium text-[#B45309] dark:text-[#FBBF24]">
                Awaiting review
              </p>
            </Link>

            <Link
              href="/admin/dealers?verified=pending"
              className="group rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#F59E0B]/60 hover:shadow-md dark:border-[#334155] dark:bg-[#1E293B]"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Pending Dealers
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F59E0B]/15 text-[#D97706] dark:text-[#FBBF24]">
                  <Building2 className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                {overview?.pendingDealers ?? 0}
              </p>
              <p className="mt-1 text-xs font-medium tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                {overview?.verifiedDealers ?? 0} verified
              </p>
            </Link>

            <Link
              href="/admin/listings?status=PUBLISHED"
              className="group rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#10B981]/60 hover:shadow-md dark:border-[#334155] dark:bg-[#1E293B]"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Published Listings
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#10B981]/15 text-[#059669] dark:text-[#34D399]">
                  <CarFront className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                {overview?.publishedListings ?? 0}
              </p>
              <p className="mt-1 text-xs font-medium text-[#059669] dark:text-[#34D399]">
                Live on marketplace
              </p>
            </Link>

            <Link
              href="/admin/users"
              className="group rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#2563EB]/60 hover:shadow-md dark:border-[#334155] dark:bg-[#1E293B]"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Users
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]">
                  <Users className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-display text-3xl font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                {overview?.totalUsers ?? 0}
              </p>
              <p className="mt-1 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                Registered accounts
              </p>
            </Link>

            <Link
              href="/admin/payments?status=SUCCEEDED"
              className="group rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#10B981]/60 hover:shadow-md dark:border-[#334155] dark:bg-[#1E293B]"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Succeeded Revenue
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#10B981]/15 text-[#059669] dark:text-[#34D399]">
                  <Wallet className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-display text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                {formatPrice(overview?.succeededRevenueTRY ?? 0, "TRY")}
              </p>
              <p className="mt-1 text-xs font-medium text-[#059669] dark:text-[#34D399]">
                Confirmed Stripe total
              </p>
            </Link>
          </div>

          {/* Quick Actions */}
          <div>
            <h2 className="mb-3 font-display text-lg font-bold text-[#0F172A] dark:text-white">
              Quick Actions
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                {
                  href: "/admin/listings?status=PENDING",
                  title: "Listings Queue",
                  subtitle: "Approve, reject & feature",
                  icon: CarFront,
                },
                {
                  href: "/admin/dealers?verified=pending",
                  title: "Verify Dealers",
                  subtitle: "Review tax numbers & badges",
                  icon: BadgeCheck,
                },
                {
                  href: "/admin/catalog",
                  title: "Catalog Manager",
                  subtitle: "Brands, models & trims",
                  icon: Layers3,
                },
                {
                  href: "/admin/users",
                  title: "Manage Users",
                  subtitle: "Suspend or reactivate",
                  icon: Users,
                },
                {
                  href: "/admin/payments",
                  title: "Payments Ledger",
                  subtitle: "Read-only Stripe records",
                  icon: CreditCard,
                },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.href}
                    href={action.href}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 transition hover:border-[#2563EB]/50 hover:shadow-sm dark:border-[#334155] dark:bg-[#1E293B] dark:hover:border-[#60A5FA]/50"
                  >
                    <div className="min-w-0">
                      <Icon className="h-4.5 w-4.5 text-[#2563EB] dark:text-[#60A5FA]" />
                      <p className="mt-2 truncate text-sm font-bold text-[#0F172A] dark:text-white">
                        {action.title}
                      </p>
                      <p className="truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {action.subtitle}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA]" />
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Recent Audit Activity */}
          <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-6 py-4 dark:border-[#334155]">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  Recent Audit Activity
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Every moderation, verification, catalog, and user mutation is
                  logged automatically.
                </p>
              </div>
              {!expandedLogs && auditLogs.length >= 10 && (
                <button
                  type="button"
                  disabled={loadingMoreLogs}
                  onClick={() => void handleLoadMoreLogs()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:opacity-60 dark:border-[#334155] dark:text-white dark:hover:bg-[#334155]"
                >
                  {loadingMoreLogs && (
                    <LoadingSpinner size="xs" srLabel="Loading logs" />
                  )}
                  View Latest 30
                </button>
              )}
            </div>

            {auditLogs.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
                No administrative actions recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#94A3B8]">
                    <tr>
                      <th className="px-6 py-3">Action</th>
                      <th className="px-4 py-3">Target</th>
                      <th className="px-4 py-3">Details</th>
                      <th className="px-4 py-3">Admin</th>
                      <th className="px-6 py-3 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#334155]">
                    {auditLogs.map((entry) => (
                      <tr
                        key={entry.id}
                        className="transition hover:bg-[#F8FAFC] dark:hover:bg-[#0B1120]/50"
                      >
                        <td className="px-6 py-3.5">
                          <AuditActionBadge action={entry.action} />
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#CBD5E1]">
                            {entry.targetType}
                          </span>
                        </td>
                        <td className="max-w-sm px-4 py-3.5 text-xs text-[#334155] dark:text-[#CBD5E1]">
                          <p className="truncate">
                            {summarizeAuditMetadata(entry)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium text-[#0F172A] dark:text-white">
                          {entry.admin.fullName}
                        </td>
                        <td className="whitespace-nowrap px-6 py-3.5 text-right text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                          {formatRelativeTime(entry.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
