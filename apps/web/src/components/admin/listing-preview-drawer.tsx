"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FIELD_LIMITS,
  ListingStatus,
  REJECTION_REASON_PRESETS,
  type AdminListingDetailDto,
} from "@repo/shared";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
} from "lucide-react";
import { ListingStatusBadge, SubscriptionBadge } from "@/components/admin/admin-badges";
import { ConfirmModal } from "@/components/admin/confirm-modal";
import { BrandLogo } from "@/components/brand-logo";
import { ListingDamageReport } from "@/components/listing-damage-report";
import { ListingGallery } from "@/components/listing-gallery";
import { LoadingSpinner } from "@/components/loading-spinner";
import { adminApi, ApiClientError } from "@/lib/api";
import {
  BODY_TYPE_LABELS,
  formatDate,
  formatFeatureLabel,
  formatMileage,
  formatPrice,
  FUEL_TYPE_LABELS,
  TRANSMISSION_LABELS,
} from "@/lib/format";
import { notify } from "@/lib/toast";

interface ListingPreviewDrawerProps {
  listingId: string | null;
  orderedListingIds: string[];
  autoAdvanceOnDecision?: boolean;
  onSelectListing: (id: string | null) => void;
  onClose: () => void;
  onListingUpdated: (listing: AdminListingDetailDto) => void;
  onListingDeleted: (listingId: string) => void;
}

export function ListingPreviewDrawer({
  listingId,
  orderedListingIds,
  autoAdvanceOnDecision = true,
  onSelectListing,
  onClose,
  onListingUpdated,
  onListingDeleted,
}: ListingPreviewDrawerProps) {
  const [listing, setListing] = useState<AdminListingDetailDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    "approve" | "reject" | "feature" | "delete" | null
  >(null);

  const [rejectFormOpen, setRejectFormOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  useEffect(() => {
    if (!listingId) {
      setListing(null);
      setRejectFormOpen(false);
      setRejectionReason("");
      setReasonError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setLoadError(null);
    setRejectFormOpen(false);
    setRejectionReason("");
    setReasonError(null);

    adminApi
      .listingById(listingId)
      .then((res) => {
        if (active) {
          setListing(res.listing);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          const msg =
            error instanceof ApiClientError
              ? error.message
              : "Failed to load listing details.";
          setLoadError(msg);
          notify.error(msg);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [listingId]);

  const currentIndex = listingId ? orderedListingIds.indexOf(listingId) : -1;
  const hasPrev = currentIndex > 0;
  const hasNext =
    currentIndex >= 0 && currentIndex < orderedListingIds.length - 1;

  function computeNextAfterDecision(): string | null {
    if (currentIndex < 0) return null;
    if (currentIndex + 1 < orderedListingIds.length) {
      return orderedListingIds[currentIndex + 1] ?? null;
    }
    if (currentIndex - 1 >= 0) {
      return orderedListingIds[currentIndex - 1] ?? null;
    }
    return null;
  }

  useEffect(() => {
    if (!listingId) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (deleteModalOpen || busyAction) return;

      const activeTag = document.activeElement?.tagName ?? "";
      const isTyping =
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT";

      if (event.key === "Escape") {
        onClose();
        return;
      }

      if (isTyping || rejectFormOpen) return;

      if ((event.key === "ArrowLeft" || event.key === "k") && hasPrev) {
        const prevId = orderedListingIds[currentIndex - 1];
        if (prevId) onSelectListing(prevId);
      } else if ((event.key === "ArrowRight" || event.key === "j") && hasNext) {
        const nextId = orderedListingIds[currentIndex + 1];
        if (nextId) onSelectListing(nextId);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [
    listingId,
    deleteModalOpen,
    busyAction,
    rejectFormOpen,
    hasPrev,
    hasNext,
    currentIndex,
    orderedListingIds,
    onSelectListing,
    onClose,
  ]);

  if (!listingId) {
    return null;
  }

  async function handleApprove() {
    if (!listing) return;
    const nextId = autoAdvanceOnDecision ? computeNextAfterDecision() : null;
    setBusyAction("approve");
    try {
      const res = await adminApi.updateListingStatus(listing.id, {
        status: ListingStatus.PUBLISHED,
      });
      setListing(res.listing);
      setRejectFormOpen(false);
      setRejectionReason("");
      setReasonError(null);
      onListingUpdated(res.listing);
      notify.success("Listing approved and published.");
      if (autoAdvanceOnDecision) {
        if (nextId) {
          onSelectListing(nextId);
        } else {
          onClose();
        }
      }
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to approve listing.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmReject() {
    if (!listing) return;
    const trimmed = rejectionReason.trim();
    if (!trimmed) {
      setReasonError("Please explain why this listing is being rejected.");
      return;
    }

    const nextId = autoAdvanceOnDecision ? computeNextAfterDecision() : null;
    setReasonError(null);
    setBusyAction("reject");
    try {
      const res = await adminApi.updateListingStatus(listing.id, {
        status: ListingStatus.DRAFT,
        rejectionReason: trimmed,
      });
      setListing(res.listing);
      setRejectFormOpen(false);
      setRejectionReason("");
      onListingUpdated(res.listing);
      notify.success("Listing rejected and seller notified.");
      if (autoAdvanceOnDecision) {
        if (nextId) {
          onSelectListing(nextId);
        } else {
          onClose();
        }
      }
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to reject listing.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  function applyRejectionPreset(presetText: string) {
    setReasonError(null);
    setRejectionReason((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return presetText;
      if (trimmed.includes(presetText)) return prev;
      return `${trimmed}\n${presetText}`;
    });
  }

  async function handleToggleFeatured() {
    if (!listing) return;
    setBusyAction("feature");
    try {
      const res = await adminApi.toggleListingFeatured(listing.id, {
        isFeatured: !listing.isFeatured,
      });
      setListing(res.listing);
      onListingUpdated(res.listing);
      notify.success(
        res.listing.isFeatured
          ? "Listing featured for 7 days."
          : "Listing removed from featured placement.",
      );
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to update featured status.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmDelete() {
    if (!listing) return;
    setBusyAction("delete");
    try {
      await adminApi.deleteListing(listing.id);
      setDeleteModalOpen(false);
      notify.success("Listing deleted permanently.");
      onListingDeleted(listing.id);
      onClose();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to delete listing.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  const enabledFeatures = listing
    ? Object.entries(listing.features)
        .filter(([, enabled]) => enabled)
        .map(([key]) => formatFeatureLabel(key))
    : [];

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Listing moderation preview"
        className="fixed inset-0 z-40 flex justify-end"
      >
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
          onClick={() => {
            if (!busyAction) onClose();
          }}
        />

        <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#E2E8F0] bg-[#FFFFFF] shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]">
          {/* Drawer Header */}
          <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4 dark:border-[#334155]">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                Listing Moderation Review
              </p>
              <h2 className="mt-0.5 truncate font-display text-lg font-bold text-[#0F172A] dark:text-white">
                {listing ? listing.title : "Vehicle Details"}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {currentIndex >= 0 && orderedListingIds.length > 0 && (
                <div className="mr-1 inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-1 py-0.5 dark:border-[#334155] dark:bg-[#0B1120]">
                  <button
                    type="button"
                    aria-label="Previous listing"
                    disabled={!hasPrev || Boolean(busyAction)}
                    onClick={() => {
                      const prevId = orderedListingIds[currentIndex - 1];
                      if (prevId) onSelectListing(prevId);
                    }}
                    className="rounded p-1 text-[#475569] transition hover:bg-[#E2E8F0] disabled:opacity-40 dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span
                    data-testid="drawer-queue-position"
                    className="px-1 text-[11px] font-semibold tabular-nums text-[#475569] dark:text-[#CBD5E1]"
                  >
                    {currentIndex + 1} / {orderedListingIds.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next listing"
                    disabled={!hasNext || Boolean(busyAction)}
                    onClick={() => {
                      const nextId = orderedListingIds[currentIndex + 1];
                      if (nextId) onSelectListing(nextId);
                    }}
                    className="rounded p-1 text-[#475569] transition hover:bg-[#E2E8F0] disabled:opacity-40 dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              {listing && (
                <Link
                  href={`/listings/${listing.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-semibold text-[#334155] transition hover:bg-[#F8FAFC] dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Live Page
                </Link>
              )}
              <button
                type="button"
                aria-label="Close drawer"
                disabled={Boolean(busyAction)}
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 dark:text-[#94A3B8] dark:hover:bg-[#334155] dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {loading ? (
              <LoadingSpinner
                variant="section"
                label="Loading listing details..."
                className="py-20"
              />
            ) : loadError || !listing ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                {loadError ?? "Listing not found."}
              </div>
            ) : (
              <div className="space-y-6">
                {/* Status Pills */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <ListingStatusBadge status={listing.status} />
                    {listing.status === ListingStatus.PENDING &&
                      listing.pendingFeaturedBoost && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#B45309] dark:text-[#FBBF24]">
                          <Sparkles className="h-3 w-3" />
                          7d Boost Queued
                        </span>
                      )}
                    {listing.isFeatured && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-2.5 py-0.5 text-[11px] font-bold text-slate-950">
                        <Sparkles className="h-3 w-3" />
                        Featured
                        {listing.featuredUntil &&
                          ` until ${formatDate(listing.featuredUntil)}`}
                      </span>
                    )}
                    {listing.status === ListingStatus.PUBLISHED &&
                      listing.expiresAt && (
                        <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]">
                          Expires {formatDate(listing.expiresAt)}
                        </span>
                      )}
                  </div>
                  <p className="text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                    Submitted {formatDate(listing.createdAt)} ·{" "}
                    {listing.viewsCount} views
                  </p>
                </div>

                {/* Rejection notice if rejected draft */}
                {listing.rejectionReason && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Recorded Rejection Reason
                    </p>
                    <p className="mt-1 text-sm text-amber-900 dark:text-amber-200">
                      {listing.rejectionReason}
                    </p>
                  </div>
                )}

                {/* Gallery */}
                <ListingGallery
                  title={listing.title}
                  images={listing.images}
                  isFeatured={listing.isFeatured}
                  isVerifiedDealer={Boolean(
                    listing.seller.dealerProfile?.isVerified,
                  )}
                />

                {/* Key Specs Grid */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#334155] dark:bg-[#0B1120]">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#334155]">
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                        <BrandLogo
                          name={listing.brand.name}
                          slug={listing.brand.slug}
                          logoUrl={listing.brand.logoUrl}
                          size="xs"
                        />
                        <span>
                          {listing.brand.name} · {listing.model.name}
                          {listing.trim ? ` · ${listing.trim.name}` : ""}
                        </span>
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                        <MapPin className="h-3.5 w-3.5" />
                        {listing.city}, {listing.district}
                      </p>
                    </div>
                    <p className="font-display text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                      {formatPrice(listing.price, listing.currency)}
                    </p>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-[#64748B] dark:text-[#94A3B8]">Year</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-[#0F172A] dark:text-white">
                        {listing.year}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B] dark:text-[#94A3B8]">
                        Mileage
                      </dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-[#0F172A] dark:text-white">
                        {formatMileage(listing.mileage)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B] dark:text-[#94A3B8]">
                        Fuel Type
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#0F172A] dark:text-white">
                        {FUEL_TYPE_LABELS[listing.fuelType]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B] dark:text-[#94A3B8]">
                        Transmission
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#0F172A] dark:text-white">
                        {TRANSMISSION_LABELS[listing.transmission]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B] dark:text-[#94A3B8]">
                        Body Type
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#0F172A] dark:text-white">
                        {BODY_TYPE_LABELS[listing.bodyType]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B] dark:text-[#94A3B8]">
                        Color
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#0F172A] dark:text-white">
                        {listing.color}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Description */}
                <div>
                  <h3 className="font-display text-sm font-bold text-[#0F172A] dark:text-white">
                    Description
                  </h3>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                    {listing.description}
                  </p>
                </div>

                {/* Damage Report */}
                <ListingDamageReport
                  bodyType={listing.bodyType}
                  damageReport={listing.damageReport}
                  compact
                />

                {/* Features JSONB */}
                <div>
                  <h3 className="font-display text-sm font-bold text-[#0F172A] dark:text-white">
                    Equipment &amp; Features ({enabledFeatures.length})
                  </h3>
                  {enabledFeatures.length === 0 ? (
                    <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      No additional features specified.
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {enabledFeatures.map((feature) => (
                        <span
                          key={feature.key}
                          className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#334155] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#CBD5E1]"
                        >
                          {feature.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Seller & Dealer Card */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#334155] dark:bg-[#0B1120]">
                  <h3 className="font-display text-sm font-bold text-[#0F172A] dark:text-white">
                    Seller &amp; Dealership Information
                  </h3>
                  <div className="mt-3 space-y-2 text-xs text-[#475569] dark:text-[#CBD5E1]">
                    <p className="flex items-center gap-2 font-semibold text-[#0F172A] dark:text-white">
                      <UserIcon className="h-3.5 w-3.5 text-[#64748B]" />
                      {listing.seller.fullName}
                      <span className="rounded-full bg-[#E2E8F0] px-2 py-0.5 text-[10px] font-semibold text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]">
                        {listing.seller.role}
                      </span>
                    </p>
                    <p className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-[#64748B]" />
                      {listing.seller.email}
                    </p>
                    {listing.seller.phone && (
                      <p className="flex items-center gap-2 tabular-nums">
                        <Phone className="h-3.5 w-3.5 text-[#64748B]" />
                        {listing.seller.phone}
                      </p>
                    )}

                    {listing.seller.dealerProfile && (
                      <div className="mt-3 border-t border-[#E2E8F0] pt-3 dark:border-[#334155]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-white">
                            <Building2 className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                            {listing.seller.dealerProfile.companyName}
                          </span>
                          {listing.seller.dealerProfile.isVerified ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-semibold text-[#059669] dark:text-[#34D399]">
                              <BadgeCheck className="h-3 w-3" />
                              Verified
                            </span>
                          ) : (
                            <span className="rounded-full bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#B45309] dark:text-[#FBBF24]">
                              Pending Verification
                            </span>
                          )}
                          <SubscriptionBadge
                            status={
                              listing.seller.dealerProfile.subscriptionStatus
                            }
                          />
                        </div>
                        <p className="mt-1 font-mono tabular-nums text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          Tax No: {listing.seller.dealerProfile.taxNumber}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {listing.seller.dealerProfile.address}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Sticky Moderation Action Footer */}
          {listing && (
            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4 dark:border-[#334155] dark:bg-[#0B1120]">
              {rejectFormOpen && (
                <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900/60 dark:bg-rose-950/30">
                  <label
                    htmlFor="drawer-rejection-reason"
                    className="block text-xs font-semibold text-rose-800 dark:text-rose-300"
                  >
                    Rejection reason (sent immediately to seller notification bell &amp; dashboard)
                  </label>
                  {listing.status === ListingStatus.PENDING && (
                    <p className="mt-1 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                      Rejecting a paid pending listing automatically issues a
                      full Stripe refund to the seller.
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {REJECTION_REASON_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyRejectionPreset(preset.text)}
                        className="rounded-full border border-rose-200 bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/70 dark:bg-[#1E293B] dark:text-rose-300 dark:hover:bg-rose-950/50"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    id="drawer-rejection-reason"
                    rows={3}
                    maxLength={FIELD_LIMITS.rejectionReason.max}
                    value={rejectionReason}
                    onChange={(e) => {
                      setRejectionReason(e.target.value);
                      if (reasonError) setReasonError(null);
                    }}
                    placeholder="e.g. Photos must clearly show all four angles and odometer reading."
                    className="mt-1.5 w-full rounded-lg border border-rose-200 bg-[#FFFFFF] p-2.5 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20 dark:border-rose-900/70 dark:bg-[#1E293B] dark:text-white"
                  />
                  <p className="mt-1 text-right font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {rejectionReason.length}/{FIELD_LIMITS.rejectionReason.max}
                  </p>
                  {reasonError && (
                    <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                      {reasonError}
                    </p>
                  )}
                  <div className="mt-2.5 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={busyAction === "reject"}
                      onClick={() => {
                        setRejectFormOpen(false);
                        setReasonError(null);
                      }}
                      className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleConfirmReject()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                    >
                      {busyAction === "reject" && (
                        <LoadingSpinner
                          size="xs"
                          tone="inverse"
                          srLabel="Rejecting listing"
                        />
                      )}
                      Confirm Reject
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleApprove()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#059669] disabled:opacity-60"
                  >
                    {busyAction === "approve" ? (
                      <LoadingSpinner
                        size="xs"
                        tone="inverse"
                        srLabel="Approving"
                      />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Approve
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setRejectFormOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-400 dark:hover:bg-rose-950/50"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleToggleFeatured()}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition disabled:opacity-60 ${
                      listing.isFeatured
                        ? "border-[#F59E0B] bg-[#F59E0B]/15 text-[#B45309] hover:bg-[#F59E0B]/25 dark:text-[#FBBF24]"
                        : "border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:hover:bg-[#334155]"
                    }`}
                  >
                    {busyAction === "feature" ? (
                      <LoadingSpinner size="xs" srLabel="Updating featured" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {listing.isFeatured ? "Unfeature" : "Feature 7d"}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setDeleteModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-60 dark:border-rose-900/60 dark:bg-[#1E293B] dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={deleteModalOpen}
        title="Delete listing permanently?"
        description={
          listing
            ? listing.status === ListingStatus.PENDING
              ? `This will remove "${listing.title}", clean up its Cloudinary images, and automatically refund any paid pending submission fee via Stripe. This action cannot be undone.`
              : `This will remove "${listing.title}" and clean up its Cloudinary images. This action cannot be undone.`
            : "This action cannot be undone."
        }
        confirmLabel="Delete Listing"
        tone="danger"
        busy={busyAction === "delete"}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteModalOpen(false)}
      />
    </>
  );
}

