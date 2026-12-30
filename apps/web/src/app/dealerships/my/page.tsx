"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BOOST_DURATION_DAYS,
  BOOST_PRICE_TRY,
  DEALER_PRO_DEFAULT_PRICE_TRY,
  DealerVerificationStatus,
  FIELD_LIMITS,
  LISTING_DURATION_DAYS,
  LISTING_PUBLISH_PRICE_TRY,
  ListingStatus,
  SubscriptionStatus,
  updateDealerProfileSchema,
  UserRole,
  type ListingDto,
  type SubscriptionSummaryDto,
} from "@repo/shared";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  ExternalLink,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmModal } from "@/components/admin/confirm-modal";
import { DealerApplicationModal } from "@/components/dealer-application-modal";
import { DealerLogoUploader } from "@/components/dealer-logo-uploader";
import { EditListingModal } from "@/components/edit-listing-modal";
import { LoadingSpinner } from "@/components/loading-spinner";
import {
  ApiClientError,
  authApi,
  dealersApi,
  listingsApi,
  paymentsApi,
} from "@/lib/api";
import {
  formatDate,
  formatMileage,
  formatPrice,
  formatRemainingDays,
  getSubscriptionStatusLabel,
  LISTING_STATUS_LABELS,
} from "@/lib/format";
import { notify } from "@/lib/toast";
import { useAuth, useI18n } from "@/providers/auth-provider";

function statusBadgeClass(status: ListingStatus): string {
  switch (status) {
    case ListingStatus.PUBLISHED:
      return "bg-[#10B981]/15 text-[#059669] dark:text-[#34D399]";
    case ListingStatus.PENDING:
      return "bg-[#F59E0B]/15 text-[#B45309] dark:text-[#FBBF24]";
    case ListingStatus.SOLD:
      return "bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]";
    case ListingStatus.EXPIRED:
      return "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400";
    default:
      return "bg-[#E2E8F0] text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]";
  }
}

export default function MyDealershipPage() {
  const router = useRouter();
  const { user, isLoading, setUserState, updateDealerProfileState } = useAuth();
  const { language, dict, fmt } = useI18n();

  const [listings, setListings] = useState<ListingDto[]>([]);
  const [subscription, setSubscription] =
    useState<SubscriptionSummaryDto | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  // Dealership profile editor state
  const [companyName, setCompanyName] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Subscription action state
  const [subBusy, setSubBusy] = useState(false);
  const [cancelSubModalOpen, setCancelSubModalOpen] = useState(false);
  const [resubmitModalOpen, setResubmitModalOpen] = useState(false);

  // Listing actions state
  const [editingListing, setEditingListing] = useState<ListingDto | null>(null);
  const [checkoutBusyId, setCheckoutBusyId] = useState<string | null>(null);
  const [publishModal, setPublishModal] = useState<{
    listing: ListingDto;
    mode: "publish" | "refresh";
  } | null>(null);
  const [publishIncludeBoost, setPublishIncludeBoost] = useState(false);
  const [submittingPublish, setSubmittingPublish] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<ListingDto | null>(null);
  const [cancellingSubmission, setCancellingSubmission] = useState(false);
  const [soldTarget, setSoldTarget] = useState<ListingDto | null>(null);
  const [markingSold, setMarkingSold] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login?next=/dealerships/my");
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user?.dealerProfile) return;
    setCompanyName(user.dealerProfile.companyName);
    setCity(user.dealerProfile.city);
    setDistrict(user.dealerProfile.district);
    setAddress(user.dealerProfile.address);
    setLogoUrl(user.dealerProfile.logoUrl ?? "");
    setLogoFile(null);
    setLogoRemoved(false);
  }, [user]);

  const loadHubData = useCallback(async () => {
    if (
      !user ||
      user.role !== UserRole.DEALER ||
      !user.dealerProfile?.isVerified
    ) {
      return;
    }
    setLoadingData(true);
    try {
      const [listingsRes, subRes] = await Promise.all([
        listingsApi.myAll(),
        paymentsApi.subscription().catch(() => null),
      ]);
      setListings(listingsRes.items);
      if (subRes) setSubscription(subRes.subscription);
    } catch {
      notify.error("Failed to load dealership inventory.");
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    void loadHubData();
  }, [loadHubData]);

  async function handleSaveDealerProfile(event: FormEvent) {
    event.preventDefault();
    const parsed = updateDealerProfileSchema.safeParse({
      companyName,
      city,
      district,
      address,
    });
    if (!parsed.success) {
      notify.error(
        parsed.error.issues[0]?.message ?? "Please complete all required fields.",
      );
      return;
    }

    setSavingProfile(true);
    try {
      let nextLogoUrl: string | null = logoRemoved
        ? null
        : logoUrl.trim()
          ? logoUrl.trim()
          : null;

      if (logoFile) {
        const uploaded = await dealersApi.uploadLogo(logoFile);
        nextLogoUrl = uploaded.logoUrl;
      }

      const res = await dealersApi.updateMe({
        ...parsed.data,
        logoUrl: nextLogoUrl,
      });
      updateDealerProfileState(res.dealerProfile);
      setLogoUrl(res.dealerProfile.logoUrl ?? "");
      setLogoFile(null);
      setLogoRemoved(false);
      notify.success("Dealership profile updated.");
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to update dealership profile.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleDealerSubscribe() {
    setSubBusy(true);
    try {
      const session = await paymentsApi.dealerSubscription();
      window.location.href = session.url;
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Unable to start Dealer Pro checkout.",
      );
    } finally {
      setSubBusy(false);
    }
  }

  async function handleConfirmCancelSub() {
    setSubBusy(true);
    try {
      const res = await paymentsApi.cancelSubscription();
      setSubscription(res.subscription);
      setCancelSubModalOpen(false);
      notify.success(
        "Auto-renewal cancelled in Stripe. Dealer Pro perks remain active through the end of this billing period.",
      );
      const me = await authApi.me().catch(() => null);
      if (me) setUserState(me.user);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to cancel auto-renewal.",
      );
    } finally {
      setSubBusy(false);
    }
  }

  async function handleResumeSub() {
    setSubBusy(true);
    try {
      const res = await paymentsApi.resumeSubscription();
      setSubscription(res.subscription);
      notify.success("Auto-renewal resumed!");
      const me = await authApi.me().catch(() => null);
      if (me) setUserState(me.user);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to resume auto-renewal.",
      );
    } finally {
      setSubBusy(false);
    }
  }

  async function handleConfirmPublishModal() {
    if (!publishModal) return;
    setSubmittingPublish(true);
    try {
      const res = await paymentsApi.publishCheckout({
        listingId: publishModal.listing.id,
        includeBoost: publishIncludeBoost,
        source: "dashboard",
        mode: publishModal.mode,
      });

      if (res.freeSubmission) {
        notify.success(
          publishModal.mode === "refresh"
            ? "Advert refresh submitted for review (Dealer Pro)."
            : "Listing submitted for review (Dealer Pro).",
        );
        setPublishModal(null);
        void loadHubData();
        return;
      }

      if (res.url) {
        window.location.href = res.url;
        return;
      }
      notify.error("Stripe checkout URL was not returned.");
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Unable to start publishing checkout.",
      );
    } finally {
      setSubmittingPublish(false);
    }
  }

  async function handleBoostListing(listingId: string) {
    setCheckoutBusyId(listingId);
    try {
      const session = await paymentsApi.boostCheckout(listingId, {
        source: "dashboard",
        publishOnSuccess: false,
      });
      window.location.href = session.url;
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Unable to start Boost checkout.",
      );
    } finally {
      setCheckoutBusyId(null);
    }
  }

  async function handleConfirmCancelSubmission() {
    if (!cancelTarget) return;
    setCancellingSubmission(true);
    try {
      const res = await listingsApi.cancelSubmission(cancelTarget.id);
      setListings((prev) =>
        prev.map((item) => (item.id === res.listing.id ? res.listing : item)),
      );
      setCancelTarget(null);
      notify.success(
        res.refunded && res.refundedAmount !== null
          ? `Submission cancelled. ₺${res.refundedAmount.toLocaleString("tr-TR")} ${res.currency ?? "TRY"} refunded.`
          : "Submission cancelled and returned to drafts.",
      );
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to cancel submission.",
      );
    } finally {
      setCancellingSubmission(false);
    }
  }

  async function handleConfirmMarkSold() {
    if (!soldTarget) return;
    setMarkingSold(true);
    try {
      const { listing } = await listingsApi.update(soldTarget.id, {
        status: ListingStatus.SOLD,
      });
      setListings((prev) =>
        prev.map((item) => (item.id === listing.id ? listing : item)),
      );
      setSoldTarget(null);
      notify.success("Listing marked as Sold.");
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to mark listing as Sold.",
      );
    } finally {
      setMarkingSold(false);
    }
  }

  async function handleDeleteListing(listingId: string) {
    try {
      await listingsApi.remove(listingId);
      setListings((prev) => prev.filter((item) => item.id !== listingId));
      notify.success("Listing deleted.");
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to delete listing.",
      );
    }
  }

  if (isLoading || !user) {
    return <LoadingSpinner variant="page" label="Loading dealership hub..." />;
  }

  if (
    user.role !== UserRole.DEALER ||
    !user.dealerProfile ||
    !user.dealerProfile.isVerified
  ) {
    const appProfile = user.dealerProfile;
    const isPending =
      appProfile?.verificationStatus === DealerVerificationStatus.PENDING;
    const isRejected =
      appProfile?.verificationStatus === DealerVerificationStatus.REJECTED;

    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-10 shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
          {isPending ? (
            <>
              <Clock className="mx-auto h-10 w-10 text-[#F59E0B]" />
              <h1 className="mt-4 font-display text-2xl font-extrabold text-[#0F172A] dark:text-white">
                {dict.dealerships.applicationPendingTitle}
              </h1>
              <p className="mt-2 text-sm text-[#64748B] dark:text-[#94A3B8]">
                {fmt(dict.dealerships.applicationPendingDesc, {
                  company: appProfile.companyName,
                })}
              </p>
              <Link
                href="/dashboard"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
              >
                Back to Dashboard
              </Link>
            </>
          ) : isRejected ? (
            <>
              <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" />
              <h1 className="mt-4 font-display text-2xl font-extrabold text-[#0F172A] dark:text-white">
                {dict.dealerships.applicationRejectedTitle}
              </h1>
              <p className="mt-2 text-sm text-[#64748B] dark:text-[#94A3B8]">
                {fmt(dict.dealerships.applicationRejectedDesc, {
                  company: appProfile.companyName,
                })}
              </p>
              {appProfile.rejectionReason && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-left text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-200">
                  <p className="text-[11px] font-bold uppercase tracking-wider">
                    {dict.notifications.reasonLabel}
                  </p>
                  <p className="mt-1 whitespace-pre-line">
                    {appProfile.rejectionReason}
                  </p>
                </div>
              )}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setResubmitModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  {dict.dealerships.applicationRejectedBtn}
                </button>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-5 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#F8FAFC] dark:border-[#334155] dark:text-[#CBD5E1]"
                >
                  Back to Dashboard
                </Link>
              </div>
              <DealerApplicationModal
                open={resubmitModalOpen}
                mode="resubmit"
                onClose={() => setResubmitModalOpen(false)}
              />
            </>
          ) : (
            <>
              <Building2 className="mx-auto h-10 w-10 text-[#2563EB] dark:text-[#60A5FA]" />
              <h1 className="mt-4 font-display text-2xl font-extrabold text-[#0F172A] dark:text-white">
                Dealership Account Required
              </h1>
              <p className="mt-2 text-sm text-[#64748B] dark:text-[#94A3B8]">
                You need a verified dealership showroom profile to manage this
                hub. You can apply from the Dealerships directory.
              </p>
              <Link
                href="/dealerships"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
              >
                Go to Dealerships
              </Link>
            </>
          )}
        </div>
      </div>
    );
  }

  const profile = user.dealerProfile;
  const publishedCount = listings.filter(
    (l) => l.status === ListingStatus.PUBLISHED,
  ).length;
  const pendingCount = listings.filter(
    (l) => l.status === ListingStatus.PENDING,
  ).length;
  const featuredCount = listings.filter((l) => l.isFeatured).length;
  const totalViews = listings.reduce((sum, l) => sum + l.viewsCount, 0);

  const subStatus: SubscriptionStatus =
    subscription?.status ??
    user.subscriptionStatus ??
    profile.subscriptionStatus;
  const subEndsAt =
    subscription?.endsAt ??
    user.subscriptionEndsAt ??
    profile.subscriptionEndsAt;
  const subCancelAtPeriodEnd = Boolean(
    subscription?.cancelAtPeriodEnd ?? user.subscriptionCancelAtPeriodEnd,
  );
  const isDealerProActive =
    subStatus === SubscriptionStatus.ACTIVE &&
    (!subEndsAt || new Date(subEndsAt).getTime() > Date.now());
  const modalPublishFee = isDealerProActive ? 0 : LISTING_PUBLISH_PRICE_TRY;
  const modalTotalFee =
    modalPublishFee + (publishIncludeBoost ? BOOST_PRICE_TRY : 0);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/dealerships"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Dealerships Directory
      </Link>

      {/* Showroom Hero Banner */}
      <div className="flex flex-col justify-between gap-6 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-xs lg:flex-row lg:items-center dark:border-[#334155] dark:bg-[#1E293B]">
        <div className="flex items-start gap-4">
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1120]">
            {profile.logoUrl ? (
              <Image
                src={profile.logoUrl}
                alt={profile.companyName}
                fill
                sizes="64px"
                className="object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#64748B]">
                <Building2 className="h-7 w-7" />
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-extrabold text-[#0F172A] dark:text-white">
                {profile.companyName}
              </h1>
              {profile.isVerified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#059669] dark:text-[#34D399]">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {dict.myDealership.verifiedBadge}
                </span>
              ) : (
                <span className="rounded-full bg-[#F59E0B]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#B45309] dark:text-[#FBBF24]">
                  {dict.myDealership.pendingVerification}
                </span>
              )}
            </div>
            <p className="inline-flex items-center gap-1.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
              <MapPin className="h-3.5 w-3.5" />
              {profile.city}, {profile.district} · {profile.address}
            </p>
            <p className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {fmt(dict.dashboard.settings.taxNo, { tax: profile.taxNumber })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={`/?dealerSlug=${encodeURIComponent(profile.slug)}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {dict.myDealership.viewPublicInventory}
          </Link>
          <Link
            href="/listings/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1D4ED8]"
          >
            <Plus className="h-4 w-4" />
            {dict.myDealership.postNewListing}
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 dark:border-[#334155] dark:bg-[#1E293B]">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {dict.myDealership.activeListings}
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#0F172A] dark:text-white">
            {publishedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 dark:border-[#334155] dark:bg-[#1E293B]">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {dict.enums.listingStatus.PENDING}
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#F59E0B]">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 dark:border-[#334155] dark:bg-[#1E293B]">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {dict.myDealership.featuredListings}
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#2563EB] dark:text-[#60A5FA]">
            {featuredCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 dark:border-[#334155] dark:bg-[#1E293B]">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {dict.myDealership.totalViews}
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#10B981]">
            {totalViews}
          </p>
        </div>
      </div>

      {/* Showroom Profile Editor + Dealer Pro Status */}
      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSaveDealerProfile}
          className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 lg:col-span-2 dark:border-[#334155] dark:bg-[#1E293B]"
        >
          <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
            {dict.dashboard.settings.dealerTitle}
          </h2>

          <div>
            <label className="mb-1.5 block text-xs font-semibold">
              {dict.dealerships.companyName}
            </label>
            <input
              type="text"
              minLength={FIELD_LIMITS.companyName.min}
              maxLength={FIELD_LIMITS.companyName.max}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
            />
          </div>

          <DealerLogoUploader
            label={dict.dealerships.logoOptional}
            currentLogoUrl={logoUrl || null}
            selectedFile={logoFile}
            removed={logoRemoved}
            disabled={savingProfile}
            onSelectFile={(file) => {
              setLogoFile(file);
              setLogoRemoved(false);
            }}
            onRemove={() => {
              setLogoFile(null);
              setLogoRemoved(true);
            }}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold">
                {dict.dealerships.city}
              </label>
              <input
                type="text"
                minLength={FIELD_LIMITS.city.min}
                maxLength={FIELD_LIMITS.city.max}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold">
                {dict.dealerships.district}
              </label>
              <input
                type="text"
                minLength={FIELD_LIMITS.district.min}
                maxLength={FIELD_LIMITS.district.max}
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold">
              {dict.dealerships.address}
            </label>
            <input
              type="text"
              minLength={FIELD_LIMITS.address.min}
              maxLength={FIELD_LIMITS.address.max}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {savingProfile && (
              <LoadingSpinner
                size="xs"
                tone="inverse"
                srLabel={dict.common.saving}
              />
            )}
            {savingProfile
              ? dict.myDealership.saving
              : dict.myDealership.saveChanges}
          </button>
        </form>

        {/* Dealer Pro Card */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                <CreditCard className="h-4 w-4" />
                {dict.dashboard.overview.dealerProPlan}
              </div>
              <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]">
                ₺{(subscription?.monthlyPriceTry ?? DEALER_PRO_DEFAULT_PRICE_TRY).toLocaleString("tr-TR")}{" "}
                {dict.common.currencyTry} {dict.common.perMonth}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
                {getSubscriptionStatusLabel(subStatus, language)}
              </h2>
              {isDealerProActive && subCancelAtPeriodEnd && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                  {dict.dashboard.billing.cancelsAtPeriodEnd}
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
              Unlimited waived ₺{LISTING_PUBLISH_PRICE_TRY} TRY publishing fees
              for dealership vehicles. Featured Boosts remain ₺{BOOST_PRICE_TRY}{" "}
              TRY for 7 days.
            </p>
            {subEndsAt && isDealerProActive && (
              <p className="text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                {subCancelAtPeriodEnd
                  ? `Active until ${formatDate(subEndsAt)} — will not auto-charge.`
                  : `Renews automatically on ${formatDate(subEndsAt)}.`}
              </p>
            )}
            {subStatus === SubscriptionStatus.PAST_DUE && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11px] text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Last renewal failed — auto-charging stopped. Resubscribe to
                  restore unlimited free submissions.
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {!isDealerProActive ? (
              <button
                type="button"
                disabled={subBusy}
                onClick={() => void handleDealerSubscribe()}
                className="w-full rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {subBusy
                  ? "Starting Stripe Checkout..."
                  : subStatus === SubscriptionStatus.NONE
                    ? fmt(dict.dashboard.billing.upgradeDealerPro, {
                        price: (
                          subscription?.monthlyPriceTry ??
                          DEALER_PRO_DEFAULT_PRICE_TRY
                        ).toLocaleString("tr-TR"),
                      })
                    : fmt(dict.dashboard.billing.resubscribe, {
                        price: (
                          subscription?.monthlyPriceTry ??
                          DEALER_PRO_DEFAULT_PRICE_TRY
                        ).toLocaleString("tr-TR"),
                      })}
              </button>
            ) : subCancelAtPeriodEnd ? (
              <button
                type="button"
                disabled={subBusy}
                onClick={() => void handleResumeSub()}
                className="w-full rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {subBusy ? "Updating..." : "Resume Auto-Renewal"}
              </button>
            ) : (
              <button
                type="button"
                disabled={subBusy}
                onClick={() => setCancelSubModalOpen(true)}
                className="w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
              >
                Cancel Auto-Renewal
              </button>
            )}

            <Link
              href="/dashboard?tab=billing"
              className="block w-full rounded-xl border border-[#E2E8F0] px-4 py-2 text-center text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
            >
              View Payment History
            </Link>
          </div>
        </div>
      </div>

      {/* Dealership Inventory */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
              Showroom Inventory ({listings.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Edit full vehicle details, publish drafts, boost live vehicles, or
              refresh expired stock.
            </p>
          </div>
          <Link
            href="/listings/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Vehicle
          </Link>
        </div>

        {loadingData ? (
          <LoadingSpinner
            variant="section"
            label="Loading showroom inventory..."
            className="mt-4"
          />
        ) : listings.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-[#CBD5E1] p-10 text-center dark:border-[#334155]">
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
              No vehicles in your showroom yet.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {listings.map((item) => {
              const cover =
                item.images.find((i) => i.isCover) ?? item.images[0];
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:flex-row sm:items-center dark:border-[#334155] dark:bg-[#0B1120]"
                >
                  <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl bg-[#E2E8F0] sm:w-36 dark:bg-[#1E293B]">
                    {cover ? (
                      <Image
                        src={cover.url}
                        alt={item.title}
                        fill
                        sizes="144px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-[#64748B]">
                        No photo
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeClass(item.status)}`}
                      >
                        {LISTING_STATUS_LABELS[item.status]}
                      </span>
                      {item.isFeatured && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-2.5 py-0.5 text-[11px] font-bold text-slate-950">
                          <Sparkles className="h-3 w-3" />
                          Featured
                          {item.featuredUntil
                            ? ` · ${formatRemainingDays(item.featuredUntil)}`
                            : ""}
                        </span>
                      )}
                      {item.status === ListingStatus.PENDING &&
                        item.pendingFeaturedBoost && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#B45309] dark:text-[#FBBF24]">
                            <Sparkles className="h-3 w-3" />
                            Pending 7d Boost
                          </span>
                        )}
                    </div>
                    <h3 className="mt-1.5 truncate font-display text-base font-bold text-[#0F172A] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-sm font-bold text-[#2563EB] dark:text-[#60A5FA]">
                      {formatPrice(item.price, item.currency)}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {item.year} · {formatMileage(item.mileage)} ·{" "}
                      {item.viewsCount} views
                    </p>
                    {item.status === ListingStatus.PUBLISHED &&
                      item.expiresAt && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                          <Clock className="h-3 w-3 text-[#2563EB] dark:text-[#60A5FA]" />
                          Live until {formatDate(item.expiresAt)} (
                          {formatRemainingDays(item.expiresAt)})
                        </p>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/listings/${item.slug}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      View
                    </Link>
                    <button
                      type="button"
                      disabled={
                        item.status === ListingStatus.PENDING ||
                        item.status === ListingStatus.SOLD
                      }
                      title={
                        item.status === ListingStatus.PENDING
                          ? "Cancel & Refund submission to edit"
                          : item.status === ListingStatus.SOLD
                            ? "Sold listings cannot be edited"
                            : "Edit listing details"
                      }
                      onClick={() => setEditingListing(item)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    {item.status === ListingStatus.PUBLISHED && (
                      <button
                        type="button"
                        onClick={() => setSoldTarget(item)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF] px-3 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] dark:border-[#60A5FA]/30 dark:bg-[#2563EB]/15 dark:text-[#93C5FD]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark as Sold
                      </button>
                    )}
                    {item.status === ListingStatus.DRAFT && (
                      <button
                        type="button"
                        onClick={() => {
                          setPublishIncludeBoost(false);
                          setPublishModal({ listing: item, mode: "publish" });
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Publish
                      </button>
                    )}
                    {item.status === ListingStatus.PENDING && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(item)}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Cancel &amp; Refund
                      </button>
                    )}
                    {item.status === ListingStatus.EXPIRED && (
                      <button
                        type="button"
                        onClick={() => {
                          setPublishIncludeBoost(false);
                          setPublishModal({ listing: item, mode: "refresh" });
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Refresh Advert
                      </button>
                    )}
                    {item.status === ListingStatus.PUBLISHED &&
                      !item.isFeatured && (
                        <button
                          type="button"
                          disabled={checkoutBusyId === item.id}
                          onClick={() => void handleBoostListing(item.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#F59E0B] px-3 py-2 text-xs font-bold text-slate-950 hover:bg-[#D97706] disabled:opacity-60"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {checkoutBusyId === item.id
                            ? "Redirecting..."
                            : `Boost 7d (₺${BOOST_PRICE_TRY})`}
                        </button>
                      )}
                    <button
                      type="button"
                      aria-label="Delete listing"
                      onClick={() => void handleDeleteListing(item.id)}
                      className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Detailed Edit Listing Modal */}
      <EditListingModal
        listing={editingListing}
        onClose={() => setEditingListing(null)}
        onUpdated={(updated) =>
          setListings((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item)),
          )
        }
      />

      {/* Publish / Refresh Modal */}
      {publishModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            publishModal.mode === "refresh"
              ? "Refresh expired advert"
              : "Publish listing"
          }
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => {
              if (!submittingPublish) setPublishModal(null);
            }}
          />
          <div className="relative z-10 w-full max-w-lg space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  {publishModal.mode === "refresh"
                    ? "Refresh Advert"
                    : "Publish Listing"}
                </h3>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {publishModal.listing.title}
                </p>
              </div>
              <button
                type="button"
                disabled={submittingPublish}
                onClick={() => setPublishModal(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#334155]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF] p-4 text-xs text-[#334155] dark:border-[#60A5FA]/30 dark:bg-[#0B1120] dark:text-[#CBD5E1]">
              {isDealerProActive ? (
                <>
                  Publishing fee is <strong>₺0 TRY</strong> with your active
                  Dealer Pro plan. Live for{" "}
                  <strong>{LISTING_DURATION_DAYS} days</strong> once approved.
                </>
              ) : (
                <>
                  Submitting charges{" "}
                  <strong>₺{LISTING_PUBLISH_PRICE_TRY} TRY</strong> via Stripe
                  Checkout. Live for{" "}
                  <strong>{LISTING_DURATION_DAYS} days</strong> after approval;{" "}
                  <strong>100% automatically refunded</strong> if rejected or
                  cancelled while pending.
                </>
              )}
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-[#F59E0B]/40 bg-[#FFFBEB] p-4 transition hover:border-[#F59E0B] dark:bg-[#F59E0B]/10">
              <input
                type="checkbox"
                checked={publishIncludeBoost}
                onChange={(e) => setPublishIncludeBoost(e.target.checked)}
                className="mt-0.5 h-4.5 w-4.5 rounded border-[#F59E0B] text-[#F59E0B]"
              />
              <div className="flex-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-white">
                    <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" />
                    7-Day Featured Boost (+7 Bonus Days)
                  </span>
                  <span className="font-extrabold text-[#B45309] dark:text-[#FBBF24]">
                    +₺{BOOST_PRICE_TRY} TRY
                  </span>
                </div>
                <p className="mt-1 text-[#475569] dark:text-[#CBD5E1]">
                  Total duration becomes{" "}
                  {LISTING_DURATION_DAYS + BOOST_DURATION_DAYS} days after
                  approval.
                </p>
              </div>
            </label>

            <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm dark:border-[#334155] dark:bg-[#0B1120]">
              <span className="font-semibold">Total Due Today</span>
              <span className="font-display text-lg font-extrabold tabular-nums">
                ₺{modalTotalFee} TRY
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submittingPublish}
                onClick={() => setPublishModal(null)}
                className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold dark:border-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingPublish}
                onClick={() => void handleConfirmPublishModal()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-5 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {submittingPublish && (
                  <LoadingSpinner
                    size="xs"
                    tone="inverse"
                    srLabel="Submitting"
                  />
                )}
                {modalTotalFee === 0
                  ? publishModal.mode === "refresh"
                    ? "Submit Refresh (Free)"
                    : "Submit for Review (Free)"
                  : publishModal.mode === "refresh"
                    ? `Pay ₺${modalTotalFee} & Refresh`
                    : `Pay ₺${modalTotalFee} & Publish`}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancel pending submission?"
        description={
          cancelTarget
            ? `Cancel review for "${cancelTarget.title}", return to Drafts, and automatically refund any paid fee.`
            : ""
        }
        confirmLabel="Cancel & Refund"
        tone="danger"
        busy={cancellingSubmission}
        onConfirm={() => void handleConfirmCancelSubmission()}
        onCancel={() => {
          if (!cancellingSubmission) setCancelTarget(null);
        }}
      />

      <ConfirmModal
        open={Boolean(soldTarget)}
        title="Mark listing as Sold?"
        description={
          soldTarget
            ? `Mark "${soldTarget.title}" as Sold and remove it from public search.`
            : ""
        }
        confirmLabel="Mark as Sold"
        busy={markingSold}
        onConfirm={() => void handleConfirmMarkSold()}
        onCancel={() => {
          if (!markingSold) setSoldTarget(null);
        }}
      />

      <ConfirmModal
        open={cancelSubModalOpen}
        title="Cancel Dealer Pro auto-renewal?"
        description={`Turn off auto-charging in Stripe immediately. Perks remain active until ${subEndsAt ? formatDate(subEndsAt) : "the end of your paid month"}.`}
        confirmLabel="Cancel Auto-Renewal"
        tone="danger"
        busy={subBusy}
        onConfirm={() => void handleConfirmCancelSub()}
        onCancel={() => {
          if (!subBusy) setCancelSubModalOpen(false);
        }}
      />
    </div>
  );
}
