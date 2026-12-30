"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  PaymentStatus,
  PaymentType,
  type AdminPaymentDto,
  type ListingsPaginationDto,
} from "@repo/shared";
import { Copy, CreditCard, ExternalLink } from "lucide-react";
import { PaymentStatusBadge } from "@/components/admin/admin-badges";
import { PaginationControls } from "@/components/admin/pagination-controls";
import { LoadingSpinner } from "@/components/loading-spinner";
import { adminApi, ApiClientError } from "@/lib/api";
import { formatDate, formatPrice } from "@/lib/format";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";

const INITIAL_PAGINATION: ListingsPaginationDto = {
  total: 0,
  page: 1,
  limit: 20,
  totalPages: 1,
};

function shortPaymentType(type: PaymentType): string {
  switch (type) {
    case PaymentType.LISTING_BOOST:
      return "Listing Boost";
    case PaymentType.LISTING_PUBLISH:
      return "Listing Publish";
    case PaymentType.LISTING_PUBLISH_AND_BOOST:
      return "Publish + Boost";
    case PaymentType.DEALER_SUBSCRIPTION:
      return "Dealer Subscription";
    case PaymentType.INDIVIDUAL_SUBSCRIPTION:
      return "Individual Pro";
  }
}

function paymentTypeBadgeClass(type: PaymentType): string {
  switch (type) {
    case PaymentType.LISTING_BOOST:
      return "bg-[#F59E0B]/15 text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FBBF24]";
    case PaymentType.LISTING_PUBLISH:
      return "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]";
    case PaymentType.LISTING_PUBLISH_AND_BOOST:
      return "bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300";
    case PaymentType.INDIVIDUAL_SUBSCRIPTION:
      return "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300";
    case PaymentType.DEALER_SUBSCRIPTION:
      return "bg-[#2563EB]/15 text-[#1D4ED8] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]";
  }
}

function AdminPaymentsContent() {
  const searchParams = useSearchParams();
  const { dict } = useI18n();

  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "ALL">(
    () => {
      const raw = searchParams.get("status")?.toUpperCase();
      if (
        raw === PaymentStatus.SUCCEEDED ||
        raw === PaymentStatus.PENDING ||
        raw === PaymentStatus.FAILED ||
        raw === PaymentStatus.REFUNDED
      ) {
        return raw;
      }
      return "ALL";
    },
  );
  const [typeFilter, setTypeFilter] = useState<PaymentType | "ALL">("ALL");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<AdminPaymentDto[]>([]);
  const [pagination, setPagination] =
    useState<ListingsPaginationDto>(INITIAL_PAGINATION);
  const [loading, setLoading] = useState(true);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.payments({
        status: statusFilter === "ALL" ? undefined : statusFilter,
        type: typeFilter === "ALL" ? undefined : typeFilter,
        page,
        limit: 20,
      });
      setItems(res.items);
      setPagination(res.pagination);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to load payments ledger.",
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, page]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  async function handleCopyIntent(intentId: string) {
    try {
      await navigator.clipboard.writeText(intentId);
      notify.success("Stripe Payment Intent ID copied.");
    } catch {
      notify.error("Could not copy to clipboard.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          {dict.admin.consoleTitle}
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
          {dict.admin.payments.title}
        </h1>
        <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
          {dict.admin.payments.subtitle}
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          aria-label="Filter by payment status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as PaymentStatus | "ALL");
            setPage(1);
          }}
          className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
        >
          <option value="ALL">All Statuses</option>
          <option value={PaymentStatus.SUCCEEDED}>Succeeded</option>
          <option value={PaymentStatus.PENDING}>Pending</option>
          <option value={PaymentStatus.FAILED}>Failed</option>
          <option value={PaymentStatus.REFUNDED}>Refunded</option>
        </select>

        <select
          aria-label="Filter by payment type"
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as PaymentType | "ALL");
            setPage(1);
          }}
          className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
        >
          <option value="ALL">All Types</option>
          <option value={PaymentType.LISTING_PUBLISH}>Listing Publish</option>
          <option value={PaymentType.LISTING_PUBLISH_AND_BOOST}>
            Publish + Boost
          </option>
          <option value={PaymentType.LISTING_BOOST}>Listing Boost</option>
          <option value={PaymentType.INDIVIDUAL_SUBSCRIPTION}>
            Individual Pro
          </option>
          <option value={PaymentType.DEALER_SUBSCRIPTION}>
            Dealer Subscription
          </option>
        </select>
      </div>

      {/* Payments Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
        {loading ? (
          <LoadingSpinner
            variant="section"
            label="Loading payments ledger..."
            className="py-16"
          />
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <CreditCard className="mx-auto h-8 w-8 text-[#94A3B8]" />
            <p className="mt-3 font-display text-lg font-bold text-[#0F172A] dark:text-white">
              No payments match these filters
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Buyer</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3">Stripe Payment Intent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#334155]">
                {items.map((payment) => (
                  <tr
                    key={payment.id}
                    className="transition hover:bg-[#F8FAFC] dark:hover:bg-[#0B1120]/50"
                  >
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                      {formatDate(payment.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-semibold text-[#0F172A] dark:text-white">
                        {payment.user.companyName ?? payment.user.fullName}
                      </p>
                      <p className="text-[#64748B] dark:text-[#94A3B8]">
                        {payment.user.email}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${paymentTypeBadgeClass(payment.type)}`}
                      >
                        {shortPaymentType(payment.type)}
                      </span>
                      {payment.listing && (
                        <Link
                          href={`/listings/${payment.listing.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 flex max-w-[200px] items-center gap-1 truncate text-[11px] font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                        >
                          <span className="truncate">
                            {payment.listing.title}
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </Link>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-display text-sm font-bold tabular-nums text-[#0F172A] dark:text-white">
                      {formatPrice(payment.amount, payment.currency)}
                    </td>
                    <td className="px-4 py-3.5">
                      <PaymentStatusBadge status={payment.status} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <code className="max-w-[220px] truncate rounded-md bg-[#F1F5F9] px-2 py-1 font-mono text-[11px] text-[#334155] dark:bg-[#0B1120] dark:text-[#CBD5E1]">
                          {payment.stripePaymentIntentId}
                        </code>
                        <button
                          type="button"
                          aria-label="Copy Stripe Payment Intent ID"
                          onClick={() =>
                            void handleCopyIntent(payment.stripePaymentIntentId)
                          }
                          className="rounded-lg p-1 text-[#64748B] transition hover:bg-[#E2E8F0] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#334155] dark:hover:text-white"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls
          pagination={pagination}
          disabled={loading}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}

export default function AdminPaymentsPage() {
  return (
    <Suspense
      fallback={
        <LoadingSpinner variant="section" label="Loading payments ledger..." />
      }
    >
      <AdminPaymentsContent />
    </Suspense>
  );
}

