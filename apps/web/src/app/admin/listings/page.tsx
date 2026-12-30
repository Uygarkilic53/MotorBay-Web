"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  FIELD_LIMITS,
  ListingStatus,
  REJECTION_REASON_PRESETS,
  type AdminListingDetailDto,
  type AdminListingSummaryDto,
  type ListingsPaginationDto,
} from "@repo/shared";
import { BadgeCheck, Check, Search, Sparkles, X } from "lucide-react";
import {
  AdminThumbnail,
  ListingStatusBadge,
} from "@/components/admin/admin-badges";
import { useAdminOverview } from "@/components/admin/admin-context";
import { ListingPreviewDrawer } from "@/components/admin/listing-preview-drawer";
import { PaginationControls } from "@/components/admin/pagination-controls";
import { BrandLogo } from "@/components/brand-logo";
import { LoadingSpinner } from "@/components/loading-spinner";
import { adminApi, ApiClientError } from "@/lib/api";
import { formatDate, formatPrice } from "@/lib/format";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";

type ListingTabValue = ListingStatus | "ALL";

const LISTING_TABS: Array<{ value: ListingTabValue; label: string }> = [
  { value: ListingStatus.PENDING, label: "Pending" },
  { value: ListingStatus.PUBLISHED, label: "Published" },
  { value: ListingStatus.DRAFT, label: "Draft" },
  { value: ListingStatus.SOLD, label: "Sold" },
  { value: ListingStatus.EXPIRED, label: "Expired" },
  { value: "ALL", label: "All" },
];

const INITIAL_PAGINATION: ListingsPaginationDto = {
  total: 0,
  page: 1,
  limit: 15,
  totalPages: 1,
};

function parseInitialTab(raw: string | null): ListingTabValue {
  if (!raw) return ListingStatus.PENDING;
  const upper = raw.toUpperCase();
  if (
    upper === "ALL" ||
    upper === ListingStatus.PENDING ||
    upper === ListingStatus.PUBLISHED ||
    upper === ListingStatus.DRAFT ||
    upper === ListingStatus.SOLD ||
    upper === ListingStatus.EXPIRED
  ) {
    return upper as ListingTabValue;
  }
  return ListingStatus.PENDING;
}

function AdminListingsContent() {
  const searchParams = useSearchParams();
  const { dict } = useI18n();
  const { refreshOverview } = useAdminOverview();

  const [statusTab, setStatusTab] = useState<ListingTabValue>(() =>
    parseInitialTab(searchParams.get("status")),
  );
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<AdminListingSummaryDto[]>([]);
  const [pagination, setPagination] =
    useState<ListingsPaginationDto>(INITIAL_PAGINATION);
  const [loading, setLoading] = useState(true);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(
    null,
  );

  // Bulk moderation state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState<"approve" | "reject" | null>(null);
  const [bulkRejectModalOpen, setBulkRejectModalOpen] = useState(false);
  const [bulkRejectionReason, setBulkRejectionReason] = useState("");
  const [bulkReasonError, setBulkReasonError] = useState<string | null>(null);

  useEffect(() => {
    const paramStatus = searchParams.get("status");
    if (paramStatus) {
      setStatusTab(parseInitialTab(paramStatus));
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

  const loadListings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listings({
        status: statusTab === "ALL" ? undefined : statusTab,
        search: debouncedSearch || undefined,
        page,
        limit: 15,
      });
      setItems(res.items);
      setPagination(res.pagination);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to load listings queue.",
      );
    } finally {
      setLoading(false);
    }
  }, [statusTab, debouncedSearch, page]);

  useEffect(() => {
    void loadListings();
    setSelectedIds(new Set());
  }, [loadListings]);

  const allVisibleSelected =
    items.length > 0 && items.every((item) => selectedIds.has(item.id));

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
      return;
    }
    const next = new Set<string>();
    for (const item of items.slice(0, 25)) {
      next.add(item.id);
    }
    setSelectedIds(next);
  }

  function toggleRowSelection(listingId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(listingId)) {
        next.delete(listingId);
      } else if (next.size < 25) {
        next.add(listingId);
      } else {
        notify.warning("Maximum 25 listings can be selected per batch.");
      }
      return next;
    });
  }

  function applyBulkPreset(presetText: string) {
    setBulkReasonError(null);
    setBulkRejectionReason((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return presetText;
      if (trimmed.includes(presetText)) return prev;
      return `${trimmed}\n${presetText}`;
    });
  }

  async function handleBulkApprove() {
    if (selectedIds.size === 0) return;
    setBulkBusy("approve");
    try {
      const res = await adminApi.bulkUpdateListingStatus({
        listingIds: Array.from(selectedIds),
        status: ListingStatus.PUBLISHED,
      });
      const succeededSet = new Set(res.succeeded.map((s) => s.id));
      setItems((prev) => {
        if (statusTab !== "ALL" && statusTab !== ListingStatus.PUBLISHED) {
          return prev.filter((item) => !succeededSet.has(item.id));
        }
        return prev.map((item) =>
          succeededSet.has(item.id)
            ? { ...item, status: ListingStatus.PUBLISHED, rejectionReason: null }
            : item,
        );
      });
      setSelectedIds(new Set());
      void refreshOverview();
      if (res.failed.length > 0) {
        notify.warning(
          `Approved ${res.succeeded.length} listings (${res.failed.length} failed).`,
        );
      } else {
        notify.success(
          `Approved ${res.succeeded.length} listing${res.succeeded.length === 1 ? "" : "s"} and notified sellers.`,
        );
      }
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Bulk approve failed.",
      );
    } finally {
      setBulkBusy(null);
    }
  }

  async function handleConfirmBulkReject() {
    const trimmed = bulkRejectionReason.trim();
    if (!trimmed) {
      setBulkReasonError("Please provide a rejection reason for the selected listings.");
      return;
    }
    setBulkReasonError(null);
    setBulkBusy("reject");
    try {
      const res = await adminApi.bulkUpdateListingStatus({
        listingIds: Array.from(selectedIds),
        status: ListingStatus.DRAFT,
        rejectionReason: trimmed,
      });
      const succeededSet = new Set(res.succeeded.map((s) => s.id));
      setItems((prev) => {
        if (statusTab !== "ALL" && statusTab !== ListingStatus.DRAFT) {
          return prev.filter((item) => !succeededSet.has(item.id));
        }
        return prev.map((item) =>
          succeededSet.has(item.id)
            ? { ...item, status: ListingStatus.DRAFT, rejectionReason: trimmed }
            : item,
        );
      });
      setBulkRejectModalOpen(false);
      setBulkRejectionReason("");
      setSelectedIds(new Set());
      void refreshOverview();
      if (res.failed.length > 0) {
        notify.warning(
          `Rejected ${res.succeeded.length} listings (${res.failed.length} failed).`,
        );
      } else {
        notify.success(
          `Rejected ${res.succeeded.length} listing${res.succeeded.length === 1 ? "" : "s"} and notified sellers.`,
        );
      }
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Bulk reject failed.",
      );
    } finally {
      setBulkBusy(null);
    }
  }

  function handleListingUpdated(updated: AdminListingDetailDto) {
    setItems((prev) => {
      if (statusTab !== "ALL" && updated.status !== statusTab) {
        return prev.filter((item) => item.id !== updated.id);
      }
      return prev.map((item) =>
        item.id === updated.id
          ? {
              ...item,
              status: updated.status,
              isFeatured: updated.isFeatured,
              featuredUntil: updated.featuredUntil,
              rejectionReason: updated.rejectionReason,
            }
          : item,
      );
    });
    setSelectedIds((prev) => {
      if (!prev.has(updated.id)) return prev;
      const next = new Set(prev);
      next.delete(updated.id);
      return next;
    });
    void refreshOverview();
  }

  function handleListingDeleted(deletedId: string) {
    setItems((prev) => prev.filter((item) => item.id !== deletedId));
    setSelectedIds((prev) => {
      if (!prev.has(deletedId)) return prev;
      const next = new Set(prev);
      next.delete(deletedId);
      return next;
    });
    setPagination((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
    void refreshOverview();
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          {dict.admin.consoleTitle}
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
          {dict.admin.listings.title}
        </h1>
        <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
          {dict.admin.listings.subtitle}
        </p>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-1.5">
          {LISTING_TABS.map((tab) => {
            const active = statusTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatusTab(tab.value);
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
            placeholder="Search title, slug, or seller email..."
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] py-2 pr-3 pl-9 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
          />
        </div>
      </div>

      {/* Sticky Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div
          data-testid="bulk-action-bar"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2563EB]/30 bg-[#EFF6FF] px-5 py-3 shadow-xs dark:border-[#2563EB]/40 dark:bg-[#1E293B]"
        >
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-[#1D4ED8] dark:text-[#93C5FD]">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              disabled={bulkBusy !== null}
              onClick={() => setSelectedIds(new Set())}
              className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:text-white"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy !== null}
              onClick={() => void handleBulkApprove()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#059669] disabled:opacity-60"
            >
              {bulkBusy === "approve" ? (
                <LoadingSpinner size="xs" tone="inverse" srLabel="Approving" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              Approve Selected
            </button>
            <button
              type="button"
              disabled={bulkBusy !== null}
              onClick={() => {
                setBulkReasonError(null);
                setBulkRejectModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-400"
            >
              <X className="h-3.5 w-3.5" />
              Reject Selected
            </button>
          </div>
        </div>
      )}

      {/* Table Card */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
        {loading ? (
          <LoadingSpinner
            variant="section"
            label="Loading listings..."
            className="py-16"
          />
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
              No listings found
            </p>
            <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
              Try adjusting your status tab or search filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#94A3B8]">
                <tr>
                  <th className="w-10 py-3 pl-5 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Select all visible listings"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
                    />
                  </th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Seller</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#334155]">
                {items.map((item) => {
                  const isSelected = selectedIds.has(item.id);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedListingId(item.id)}
                      className={`cursor-pointer transition hover:bg-[#F8FAFC] dark:hover:bg-[#0B1120]/60 ${
                        isSelected ? "bg-[#EFF6FF]/60 dark:bg-[#2563EB]/10" : ""
                      }`}
                    >
                      <td
                        className="py-3.5 pl-5 pr-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.title}`}
                          checked={isSelected}
                          onChange={() => toggleRowSelection(item.id)}
                          className="h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
                        />
                      </td>
                      <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3.5">
                        <AdminThumbnail
                          src={item.coverImageUrl}
                          alt={item.title}
                        />
                        <div className="min-w-0 max-w-xs">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                            <BrandLogo
                              name={item.brand.name}
                              slug={item.brand.slug}
                              logoUrl={item.brand.logoUrl}
                              size="xs"
                            />
                            <span className="truncate">
                              {item.brand.name} · {item.model.name} ·{" "}
                              <span className="tabular-nums">{item.year}</span>
                            </span>
                          </p>
                          <p className="truncate font-semibold text-[#0F172A] dark:text-white">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                            {item.city}, {item.district}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-display text-sm font-bold tabular-nums text-[#0F172A] dark:text-white">
                      {formatPrice(item.price, item.currency)}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-white">
                        <span className="max-w-[160px] truncate">
                          {item.seller.dealerProfile?.companyName ??
                            item.seller.fullName}
                        </span>
                        {item.seller.dealerProfile?.isVerified && (
                          <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                        )}
                      </div>
                      <p className="max-w-[180px] truncate text-[#64748B] dark:text-[#94A3B8]">
                        {item.seller.email}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ListingStatusBadge status={item.status} />
                        {item.status === ListingStatus.PENDING &&
                          item.pendingFeaturedBoost && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/20 px-2 py-0.5 text-[10px] font-bold text-[#B45309] dark:text-[#FBBF24]">
                              <Sparkles className="h-2.5 w-2.5" />
                              7d Boost Queued
                            </span>
                          )}
                        {item.isFeatured && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-2 py-0.5 text-[10px] font-bold text-slate-950">
                            <Sparkles className="h-2.5 w-2.5" />
                            Featured
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                      {formatDate(item.createdAt)}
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

      <ListingPreviewDrawer
        listingId={selectedListingId}
        orderedListingIds={items.map((item) => item.id)}
        autoAdvanceOnDecision={statusTab !== "ALL"}
        onSelectListing={setSelectedListingId}
        onClose={() => setSelectedListingId(null)}
        onListingUpdated={handleListingUpdated}
        onListingDeleted={handleListingDeleted}
      />

      {/* Bulk Reject Modal */}
      {bulkRejectModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bulk reject listings"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => {
              if (!bulkBusy) setBulkRejectModalOpen(false);
            }}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  Reject {selectedIds.size} Selected Listing
                  {selectedIds.size === 1 ? "" : "s"}
                </h2>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  This reason will be saved on every selected listing and sent
                  immediately to each seller&apos;s notification bell. Any paid
                  pending listings will be automatically refunded via Stripe.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                disabled={Boolean(bulkBusy)}
                onClick={() => setBulkRejectModalOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#334155]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {REJECTION_REASON_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyBulkPreset(preset.text)}
                  className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <textarea
              rows={4}
              maxLength={FIELD_LIMITS.rejectionReason.max}
              value={bulkRejectionReason}
              onChange={(e) => {
                setBulkRejectionReason(e.target.value);
                if (bulkReasonError) setBulkReasonError(null);
              }}
              placeholder="Explain why these listings need updates..."
              className="mt-3 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
            />
            <p className="mt-1 text-right font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {bulkRejectionReason.length}/{FIELD_LIMITS.rejectionReason.max}
            </p>
            {bulkReasonError && (
              <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                {bulkReasonError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(bulkBusy)}
                onClick={() => setBulkRejectModalOpen(false)}
                className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkBusy !== null}
                onClick={() => void handleConfirmBulkReject()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {bulkBusy === "reject" && (
                  <LoadingSpinner
                    size="xs"
                    tone="inverse"
                    srLabel="Rejecting"
                  />
                )}
                Confirm Bulk Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminListingsPage() {
  return (
    <Suspense
      fallback={
        <LoadingSpinner variant="section" label="Loading listings queue..." />
      }
    >
      <AdminListingsContent />
    </Suspense>
  );
}

