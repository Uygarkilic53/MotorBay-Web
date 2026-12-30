"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  DEALER_REJECTION_REASON_PRESETS,
  DealerVerificationStatus,
  FIELD_LIMITS,
  type AdminDealerDto,
  type ListingsPaginationDto,
} from "@repo/shared";
import { BadgeCheck, Building2, Search, X, XCircle } from "lucide-react";
import {
  AdminThumbnail,
  SubscriptionBadge,
} from "@/components/admin/admin-badges";
import { useAdminOverview } from "@/components/admin/admin-context";
import { PaginationControls } from "@/components/admin/pagination-controls";
import { LoadingSpinner } from "@/components/loading-spinner";
import { adminApi, ApiClientError } from "@/lib/api";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";

type DealerFilterTab = "pending" | "verified" | "rejected" | "all";

const INITIAL_PAGINATION: ListingsPaginationDto = {
  total: 0,
  page: 1,
  limit: 15,
  totalPages: 1,
};

function parseDealerTab(raw: string | null): DealerFilterTab {
  if (
    raw === "verified" ||
    raw === "rejected" ||
    raw === "all" ||
    raw === "pending"
  ) {
    return raw;
  }
  return "pending";
}

function AdminDealersContent() {
  const searchParams = useSearchParams();
  const { dict, fmt } = useI18n();
  const { refreshOverview } = useAdminOverview();

  const [verifiedTab, setVerifiedTab] = useState<DealerFilterTab>(() =>
    parseDealerTab(searchParams.get("verified")),
  );
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [dealers, setDealers] = useState<AdminDealerDto[]>([]);
  const [pagination, setPagination] =
    useState<ListingsPaginationDto>(INITIAL_PAGINATION);
  const [loading, setLoading] = useState(true);

  const [verifyTarget, setVerifyTarget] = useState<AdminDealerDto | null>(null);
  const [unverifyReason, setUnverifyReason] = useState("");
  const [rejectTarget, setRejectTarget] = useState<AdminDealerDto | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);

  const dealerTabs: Array<{ value: DealerFilterTab; label: string }> = [
    { value: "pending", label: dict.admin.dealers.tabPending },
    { value: "verified", label: dict.admin.dealers.tabVerified },
    { value: "rejected", label: dict.admin.dealers.tabRejected },
    { value: "all", label: dict.admin.dealers.tabAll },
  ];

  useEffect(() => {
    const param = searchParams.get("verified");
    if (param) {
      setVerifiedTab(parseDealerTab(param));
      setPage(1);
    }
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!verifyTarget && !rejectTarget) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        setVerifyTarget(null);
        setRejectTarget(null);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [verifyTarget, rejectTarget, busy]);

  const loadDealers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.dealers({
        verified: verifiedTab,
        search: debouncedSearch || undefined,
        page,
        limit: 15,
      });
      setDealers(res.items);
      setPagination(res.pagination);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to load dealerships.",
      );
    } finally {
      setLoading(false);
    }
  }, [verifiedTab, debouncedSearch, page]);

  useEffect(() => {
    void loadDealers();
  }, [loadDealers]);

  function openVerifyOrUnverify(dealer: AdminDealerDto) {
    setUnverifyReason("");
    setVerifyTarget(dealer);
  }

  function openReject(dealer: AdminDealerDto) {
    setRejectReason("");
    setRejectTarget(dealer);
  }

  async function handleConfirmVerify() {
    if (!verifyTarget) return;
    const nextIsVerified = !verifyTarget.isVerified;
    setBusy(true);
    try {
      const res = await adminApi.verifyDealer(verifyTarget.id, {
        isVerified: nextIsVerified,
        ...(!nextIsVerified && unverifyReason.trim()
          ? { reason: unverifyReason.trim() }
          : {}),
      });
      setDealers((prev) => {
        if (
          (verifiedTab === "pending" &&
            res.dealer.verificationStatus !==
              DealerVerificationStatus.PENDING) ||
          (verifiedTab === "verified" &&
            res.dealer.verificationStatus !==
              DealerVerificationStatus.VERIFIED) ||
          (verifiedTab === "rejected" &&
            res.dealer.verificationStatus !== DealerVerificationStatus.REJECTED)
        ) {
          return prev.filter((item) => item.id !== res.dealer.id);
        }
        return prev.map((item) =>
          item.id === res.dealer.id ? res.dealer : item,
        );
      });
      notify.success(
        res.dealer.isVerified
          ? `${res.dealer.companyName} is now Verified.`
          : `${res.dealer.companyName} verification revoked.`,
      );
      setVerifyTarget(null);
      setUnverifyReason("");
      void refreshOverview();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to update dealer verification.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReject() {
    if (!rejectTarget) return;
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      notify.error("Please enter a rejection message.");
      return;
    }

    setBusy(true);
    try {
      const res = await adminApi.rejectDealer(rejectTarget.id, {
        rejectionReason: trimmed,
      });
      setDealers((prev) => {
        if (verifiedTab === "pending" || verifiedTab === "verified") {
          return prev.filter((item) => item.id !== res.dealer.id);
        }
        return prev.map((item) =>
          item.id === res.dealer.id ? res.dealer : item,
        );
      });
      notify.success(
        fmt(dict.admin.dealers.rejectSuccess, {
          company: res.dealer.companyName,
        }),
      );
      setRejectTarget(null);
      setRejectReason("");
      void refreshOverview();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : dict.admin.dealers.rejectFailed,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          {dict.admin.consoleTitle}
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
          {dict.admin.dealers.title}
        </h1>
        <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
          {dict.admin.dealers.subtitle}
        </p>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-1.5">
          {dealerTabs.map((tab) => {
            const active = verifiedTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setVerifiedTab(tab.value);
                  setPage(1);
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
          />
          <input
            type="search"
            maxLength={FIELD_LIMITS.adminSearchQuery.max}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={dict.admin.dealers.searchPlaceholder}
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] py-2 pr-3 pl-9 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
          />
        </div>
      </div>

      {/* Dealers Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
        {loading ? (
          <LoadingSpinner
            variant="section"
            label="Loading dealerships..."
            className="py-16"
          />
        ) : dealers.length === 0 ? (
          <div className="p-12 text-center">
            <Building2 className="mx-auto h-8 w-8 text-[#94A3B8]" />
            <p className="mt-3 font-display text-lg font-bold text-[#0F172A] dark:text-white">
              {dict.admin.dealers.empty}
            </p>
            <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
              Switch tabs or clear your search query to view all showrooms.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-5 py-3">Dealership</th>
                  <th className="px-4 py-3">Tax Number</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Subscription</th>
                  <th className="px-4 py-3 text-right">Active Listings</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#334155]">
                {dealers.map((dealer) => {
                  const status =
                    dealer.verificationStatus ??
                    (dealer.isVerified
                      ? DealerVerificationStatus.VERIFIED
                      : DealerVerificationStatus.PENDING);

                  return (
                    <tr
                      key={dealer.id}
                      className="transition hover:bg-[#F8FAFC] dark:hover:bg-[#0B1120]/50"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <AdminThumbnail
                            src={dealer.logoUrl}
                            alt={dealer.companyName}
                            className="h-11 w-11"
                            fallbackLabel="Logo"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#0F172A] dark:text-white">
                              {dealer.companyName}
                            </p>
                            <p className="truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                              {dealer.user.fullName} · {dealer.user.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs tabular-nums text-[#334155] dark:text-[#CBD5E1]">
                        {dealer.taxNumber}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[#475569] dark:text-[#CBD5E1]">
                        {dealer.city}, {dealer.district}
                      </td>
                      <td className="px-4 py-3.5">
                        <SubscriptionBadge status={dealer.subscriptionStatus} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-[#0F172A] dark:text-white">
                        {dealer.activeListingsCount}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1">
                          {status === DealerVerificationStatus.VERIFIED ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]">
                              <BadgeCheck className="h-3.5 w-3.5" />
                              Verified
                            </span>
                          ) : status === DealerVerificationStatus.REJECTED ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                              <XCircle className="h-3.5 w-3.5" />
                              Rejected
                            </span>
                          ) : (
                            <span className="inline-flex whitespace-nowrap rounded-full bg-[#F59E0B]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FBBF24]">
                              Pending
                            </span>
                          )}
                          {status === DealerVerificationStatus.REJECTED &&
                            dealer.rejectionReason && (
                              <p
                                title={dealer.rejectionReason}
                                className="max-w-[200px] truncate text-[11px] text-rose-700 dark:text-rose-300"
                              >
                                {dealer.rejectionReason}
                              </p>
                            )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {status === DealerVerificationStatus.VERIFIED ? (
                            <button
                              type="button"
                              onClick={() => openVerifyOrUnverify(dealer)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-400"
                            >
                              <BadgeCheck className="h-3.5 w-3.5" />
                              {dict.admin.dealers.unverify}
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openVerifyOrUnverify(dealer)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#059669]"
                              >
                                <BadgeCheck className="h-3.5 w-3.5" />
                                {dict.admin.dealers.verify}
                              </button>
                              {status === DealerVerificationStatus.PENDING && (
                                <button
                                  type="button"
                                  onClick={() => openReject(dealer)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  {dict.admin.dealers.reject}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      {/* Verify / Unverify Modal */}
      {verifyTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => {
              if (!busy) setVerifyTarget(null);
            }}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                {verifyTarget.isVerified
                  ? "Revoke dealer verification?"
                  : "Verify dealership?"}
              </h2>
              <button
                type="button"
                aria-label="Close"
                disabled={busy}
                onClick={() => setVerifyTarget(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#334155]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
              {verifyTarget.isVerified
                ? `Revoking "${verifyTarget.companyName}" will demote the account back to Individual status, hide the showroom from the public directory, and turn off Dealer Pro auto-renewal if active.`
                : `Approve "${verifyTarget.companyName}" (Tax No: ${verifyTarget.taxNumber}), promote the account to Dealer role, and grant the Verified Dealer badge. Any active Individual Pro subscription will be cancelled with a prorated refund.`}
            </p>

            {verifyTarget.isVerified && (
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="unverify-reason"
                    className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                  >
                    {dict.admin.dealers.unverifyReasonLabel}
                  </label>
                  <span className="font-mono text-[11px] text-[#64748B]">
                    {unverifyReason.length}/{FIELD_LIMITS.rejectionReason.max}
                  </span>
                </div>
                <textarea
                  id="unverify-reason"
                  rows={3}
                  maxLength={FIELD_LIMITS.rejectionReason.max}
                  value={unverifyReason}
                  onChange={(e) => setUnverifyReason(e.target.value)}
                  placeholder={dict.admin.dealers.unverifyReasonPlaceholder}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
                />
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setVerifyTarget(null)}
                className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] dark:border-[#334155] dark:text-[#CBD5E1]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmVerify()}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-60 ${
                  verifyTarget.isVerified
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-[#10B981] hover:bg-[#059669]"
                }`}
              >
                {busy && (
                  <LoadingSpinner size="xs" tone="inverse" srLabel="Working" />
                )}
                {verifyTarget.isVerified
                  ? "Confirm Unverify"
                  : "Confirm Verify"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Dealership Modal */}
      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={dict.admin.dealers.rejectModalTitle}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => {
              if (!busy) setRejectTarget(null);
            }}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  {dict.admin.dealers.rejectModalTitle}
                </h2>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {fmt(dict.admin.dealers.rejectModalDesc, {
                    company: rejectTarget.companyName,
                    tax: rejectTarget.taxNumber,
                  })}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                disabled={busy}
                onClick={() => setRejectTarget(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#334155]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                {dict.admin.dealers.rejectPresetsLabel}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DEALER_REJECTION_REASON_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setRejectReason(preset.text)}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#334155] transition hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] hover:text-[#2563EB] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#CBD5E1] dark:hover:text-[#60A5FA]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="dealer-reject-reason"
                  className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                >
                  {dict.admin.dealers.rejectReasonLabel} *
                </label>
                <span className="font-mono text-[11px] text-[#64748B]">
                  {rejectReason.length}/{FIELD_LIMITS.rejectionReason.max}
                </span>
              </div>
              <textarea
                id="dealer-reject-reason"
                rows={4}
                required
                maxLength={FIELD_LIMITS.rejectionReason.max}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder={dict.admin.dealers.rejectReasonPlaceholder}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] dark:border-[#334155] dark:text-[#CBD5E1]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !rejectReason.trim()}
                onClick={() => void handleConfirmReject()}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {busy && (
                  <LoadingSpinner size="xs" tone="inverse" srLabel="Rejecting" />
                )}
                {dict.admin.dealers.rejectConfirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminDealersPage() {
  return (
    <Suspense
      fallback={<LoadingSpinner variant="section" label="Loading dealers..." />}
    >
      <AdminDealersContent />
    </Suspense>
  );
}
