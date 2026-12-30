"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BOOST_DURATION_DAYS,
  BOOST_PRICE_TRY,
  DEALER_PRO_DEFAULT_PRICE_TRY,
  DealerVerificationStatus,
  FIELD_LIMITS,
  INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT,
  INDIVIDUAL_PRO_PRICE_TRY,
  LanguagePreference,
  LISTING_DURATION_DAYS,
  LISTING_PUBLISH_PRICE_TRY,
  ListingStatus,
  NotificationType,
  SubscriptionStatus,
  ThemePreference,
  updateProfileSchema,
  UserRole,
  type ListingDto,
  type ListingsPaginationDto,
  type NotificationDto,
  type NotificationSseEvent,
  type PaymentDto,
  type SubscriptionSummaryDto,
} from "@repo/shared";
import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  Building2,
  CarFront,
  CheckCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  ExternalLink,
  Languages,
  LayoutDashboard,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { formatRelativeTime } from "@/components/admin/admin-badges";
import { ConfirmModal } from "@/components/admin/confirm-modal";
import { PaginationControls } from "@/components/admin/pagination-controls";
import { DealerApplicationModal } from "@/components/dealer-application-modal";
import { EditListingModal } from "@/components/edit-listing-modal";
import { LoadingSpinner } from "@/components/loading-spinner";
import { NotificationDetailModal } from "@/components/notification-detail-modal";
import {
  ApiClientError,
  authApi,
  listingsApi,
  notificationsApi,
  paymentsApi,
  usersApi,
} from "@/lib/api";
import {
  formatDate,
  formatMileage,
  formatPrice,
  formatRemainingDays,
  getListingStatusLabel,
  getPaymentStatusLabel,
  getPaymentTypeLabel,
  getSubscriptionStatusLabel,
} from "@/lib/format";
import { sanitizePhone } from "@/lib/input-sanitizers";
import { notify } from "@/lib/toast";
import { useAuth, useI18n } from "@/providers/auth-provider";
import { useNotifications } from "@/providers/notifications-provider";

type DashboardTab =
  | "overview"
  | "listings"
  | "notifications"
  | "billing"
  | "settings";

const VALID_DASHBOARD_TABS: DashboardTab[] = [
  "overview",
  "listings",
  "notifications",
  "billing",
  "settings",
];

function statusBadgeClass(status: ListingStatus): string {
  switch (status) {
    case ListingStatus.PUBLISHED:
      return "bg-[#10B981]/15 text-[#059669] dark:text-[#34D399]";
    case ListingStatus.PENDING:
      return "bg-[#F59E0B]/15 text-[#B45309] dark:text-[#FBBF24]";
    case ListingStatus.SOLD:
      return "bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]";
    default:
      return "bg-[#E2E8F0] text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]";
  }
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    isLoading,
    theme,
    setUserState,
    updateTheme,
  } = useAuth();
  const { language, dict, fmt, updateLanguage } = useI18n();

  const {
    unreadCount,
    markAsRead,
    markAllAsRead,
    removeNotification,
    clearReadNotifications,
  } = useNotifications();

  const initialTab =
    (searchParams.get("tab") as DashboardTab | null) ?? "overview";
  const [activeTab, setActiveTab] = useState<DashboardTab>(
    VALID_DASHBOARD_TABS.includes(initialTab) ? initialTab : "overview",
  );

  const [myListings, setMyListings] = useState<ListingDto[]>([]);
  const [payments, setPayments] = useState<PaymentDto[]>([]);
  const [subscriptionSummary, setSubscriptionSummary] =
    useState<SubscriptionSummaryDto | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [cancelSubModalOpen, setCancelSubModalOpen] = useState(false);
  const [subscriptionActionBusy, setSubscriptionActionBusy] = useState(false);

  // Notifications tab state
  const [notificationItems, setNotificationItems] = useState<NotificationDto[]>(
    [],
  );
  const [notificationPagination, setNotificationPagination] =
    useState<ListingsPaginationDto>({
      total: 0,
      page: 1,
      limit: 15,
      totalPages: 1,
    });
  const [notificationUnreadOnly, setNotificationUnreadOnly] = useState(false);
  const [notificationPage, setNotificationPage] = useState(1);
  const [loadingNotifications, setLoadingNotifications] = useState(false);

  // Detailed Notification modal state
  const [selectedNotification, setSelectedNotification] =
    useState<NotificationDto | null>(null);

  // Edit listing modal state
  const [editingListing, setEditingListing] = useState<ListingDto | null>(null);
  const [editInitialSection, setEditInitialSection] = useState<1 | 2 | 3>(1);

  // Mark as Sold confirmation state
  const [soldTarget, setSoldTarget] = useState<ListingDto | null>(null);
  const [markingSold, setMarkingSold] = useState(false);

  const verifiedPaymentRef = useRef<string | null>(null);

  // Profile form state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [checkoutBusyId, setCheckoutBusyId] = useState<string | null>(null);

  // Publish / Refresh Advert modal state
  const [publishModal, setPublishModal] = useState<{
    listing: ListingDto;
    mode: "publish" | "refresh";
  } | null>(null);
  const [publishIncludeBoost, setPublishIncludeBoost] = useState(false);
  const [submittingPublishModal, setSubmittingPublishModal] = useState(false);

  // Cancel & Refund pending submission modal state
  const [cancelTarget, setCancelTarget] = useState<ListingDto | null>(null);
  const [cancellingSubmission, setCancellingSubmission] = useState(false);

  // Dealership application edit & resubmit modal state
  const [resubmitDealerModalOpen, setResubmitDealerModalOpen] = useState(false);

  useEffect(() => {
    const tabParam = searchParams.get("tab") as DashboardTab | null;
    if (tabParam && VALID_DASHBOARD_TABS.includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login?next=/dashboard");
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setPhone(user.phone ?? "");
  }, [user]);

  const loadDashboardData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const [listingsRes, paymentsRes, subRes] = await Promise.all([
        listingsApi.myAll(),
        paymentsApi.myPayments(),
        paymentsApi.subscription().catch(() => null),
      ]);
      setMyListings(listingsRes.items);
      setPayments(paymentsRes.items);
      if (subRes) {
        setSubscriptionSummary(subRes.subscription);
      }
    } catch {
      notify.error(dict.dashboard.billing.loadError);
    } finally {
      setLoadingData(false);
    }
  }, [user, dict.dashboard.billing.loadError]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  // Verify Stripe Checkout session on redirect back to dashboard
  useEffect(() => {
    if (isLoading || !user) return;
    const paymentParam = searchParams.get("payment");
    if (!paymentParam) return;

    const sessionId = searchParams.get("session_id");
    const guardKey = `${paymentParam}:${sessionId ?? "none"}`;
    if (verifiedPaymentRef.current === guardKey) {
      return;
    }
    verifiedPaymentRef.current = guardKey;

    if (
      (paymentParam === "boost_success" ||
        paymentParam === "publish_success") &&
      sessionId
    ) {
      paymentsApi
        .verifySession(sessionId)
        .then((res) => {
          if (res.status === "succeeded") {
            if (res.mode === "refresh") {
              notify.success(
                res.pendingFeaturedBoost
                  ? dict.dashboard.billing.paymentRefreshBoost
                  : dict.dashboard.billing.paymentRefresh,
              );
            } else if (
              res.mode === "publish" ||
              res.listingStatus === ListingStatus.PENDING
            ) {
              notify.success(
                res.pendingFeaturedBoost
                  ? dict.dashboard.billing.paymentPublishBoost
                  : dict.dashboard.billing.paymentPublish,
              );
            } else {
              notify.success(dict.dashboard.billing.paymentBoost);
            }
            void loadDashboardData();
            router.replace("/dashboard?tab=listings", { scroll: false });
          } else if (res.source === "wizard" && res.listingId) {
            router.replace(
              `/listings/new?step=4&listingId=${res.listingId}&payment=failed`,
            );
          } else {
            notify.error(dict.dashboard.billing.paymentFailed);
            router.replace("/dashboard?tab=listings", { scroll: false });
          }
        })
        .catch((error: unknown) => {
          const msg =
            error instanceof ApiClientError
              ? error.message
              : dict.dashboard.billing.paymentVerifyError;
          notify.error(msg);
          router.replace("/dashboard?tab=listings", { scroll: false });
        });
      return;
    }

    if (paymentParam === "sub_success" && sessionId) {
      paymentsApi
        .verifySession(sessionId)
        .then(async (res) => {
          if (res.status === "succeeded") {
            notify.success(
              user.role === UserRole.DEALER && user.dealerProfile?.isVerified
                ? dict.dashboard.billing.subDealerActivated
                : dict.dashboard.billing.subIndividualActivated,
            );
            try {
              const me = await authApi.me();
              setUserState(me.user);
            } catch {
              // Non-blocking auth snapshot refresh
            }
            void loadDashboardData();
          } else {
            notify.warning(dict.dashboard.billing.subProcessing);
          }
        })
        .catch((error: unknown) => {
          notify.error(
            error instanceof ApiClientError
              ? error.message
              : dict.dashboard.billing.subVerifyError,
          );
        })
        .finally(() => {
          router.replace("/dashboard?tab=billing", { scroll: false });
        });
      return;
    }

    if (paymentParam === "cancelled") {
      const cancelledListingId = searchParams.get("listingId");
      if (cancelledListingId) {
        void paymentsApi.cancelBoost(cancelledListingId).catch(() => {
          // Non-blocking cleanup
        });
      }
      notify.info(dict.dashboard.billing.paymentCancelled);
      const tab = searchParams.get("tab") ?? "listings";
      router.replace(`/dashboard?tab=${tab}`, { scroll: false });
    }
  }, [isLoading, user, searchParams, router, loadDashboardData, setUserState, dict.dashboard.billing]);

  const loadNotificationsTab = useCallback(async () => {
    if (!user) return;
    setLoadingNotifications(true);
    try {
      const res = await notificationsApi.list({
        unreadOnly: notificationUnreadOnly || undefined,
        page: notificationPage,
        limit: 15,
      });
      setNotificationItems(res.items);
      setNotificationPagination(res.pagination);
    } catch {
      notify.error(dict.dashboard.notifications.loadError);
    } finally {
      setLoadingNotifications(false);
    }
  }, [user, notificationUnreadOnly, notificationPage, dict.dashboard.notifications.loadError]);

  useEffect(() => {
    if (activeTab === "notifications") {
      void loadNotificationsTab();
    }
  }, [activeTab, loadNotificationsTab]);

  useEffect(() => {
    if (activeTab !== "notifications") return;

    function handleSseEvent(evt: Event) {
      const detail = (evt as CustomEvent<NotificationSseEvent>).detail;
      if (!detail) return;
      if (detail.type === "notification") {
        void loadNotificationsTab();
      } else if (detail.type === "read") {
        setNotificationItems((prev) => {
          if (notificationUnreadOnly) {
            return prev.filter((item) => item.id !== detail.notificationId);
          }
          return prev.map((item) =>
            item.id === detail.notificationId
              ? { ...item, isRead: true, readAt: detail.readAt }
              : item,
          );
        });
      } else if (detail.type === "read_all") {
        setNotificationItems((prev) =>
          notificationUnreadOnly
            ? []
            : prev.map((item) =>
                item.isRead
                  ? item
                  : { ...item, isRead: true, readAt: detail.readAt },
              ),
        );
      } else if (detail.type === "deleted") {
        setNotificationItems((prev) =>
          prev.filter((item) => item.id !== detail.notificationId),
        );
      } else if (detail.type === "cleared_read") {
        setNotificationItems((prev) => prev.filter((item) => !item.isRead));
      }
    }

    window.addEventListener("motorbay:notification", handleSseEvent);
    return () =>
      window.removeEventListener("motorbay:notification", handleSseEvent);
  }, [activeTab, notificationUnreadOnly, loadNotificationsTab]);

  useEffect(() => {
    const editId = searchParams.get("edit");
    if (!editId || loadingData || myListings.length === 0) {
      return;
    }

    const matched = myListings.find((item) => item.id === editId);
    if (matched) {
      setActiveTab("listings");
      openEditModal(matched);
      router.replace("/dashboard?tab=listings", { scroll: false });
    }
  }, [searchParams, loadingData, myListings, router]);

  useEffect(() => {
    const notificationId = searchParams.get("notificationId");
    if (!notificationId || !user) {
      return;
    }

    setActiveTab("notifications");
    const foundLocal = notificationItems.find((n) => n.id === notificationId);
    if (foundLocal) {
      setSelectedNotification(foundLocal);
      if (!foundLocal.isRead) {
        void markAsRead(foundLocal.id);
      }
      router.replace("/dashboard?tab=notifications", { scroll: false });
      return;
    }

    let active = true;
    notificationsApi
      .getById(notificationId)
      .then((res) => {
        if (!active) return;
        setSelectedNotification(res.notification);
        if (!res.notification.isRead) {
          void markAsRead(res.notification.id);
        }
      })
      .catch(() => {
        if (active) {
          notify.error(dict.dashboard.notifications.detailLoadError);
        }
      })
      .finally(() => {
        if (active) {
          router.replace("/dashboard?tab=notifications", { scroll: false });
        }
      });

    return () => {
      active = false;
    };
  }, [searchParams, user, notificationItems, markAsRead, router, dict.dashboard.notifications.detailLoadError]);

  function openEditModal(listing: ListingDto, section: 1 | 2 | 3 = 1) {
    if (
      listing.status === ListingStatus.PENDING ||
      listing.status === ListingStatus.SOLD
    ) {
      notify.info(
        listing.status === ListingStatus.PENDING
          ? dict.dashboard.listings.cannotEditPending
          : dict.dashboard.listings.cannotEditSold,
      );
      return;
    }
    setEditInitialSection(section);
    setEditingListing(listing);
  }

  function handleNotificationNavigate(notification: NotificationDto) {
    const url = notification.actionUrl;
    setSelectedNotification(null);
    if (!url) return;

    if (url.includes("&edit=")) {
      const match = url.match(/edit=([0-9a-f-]+)/i);
      const target = match ? myListings.find((l) => l.id === match[1]) : null;
      if (target) {
        setActiveTab("listings");
        openEditModal(target);
        return;
      }
    }
    router.push(url);
  }

  async function handleConfirmMarkSold() {
    if (!soldTarget) return;
    setMarkingSold(true);
    try {
      const { listing } = await listingsApi.update(soldTarget.id, {
        status: ListingStatus.SOLD,
      });
      setMyListings((prev) =>
        prev.map((item) => (item.id === listing.id ? listing : item)),
      );
      setSoldTarget(null);
      notify.success(dict.dashboard.listings.markedSoldToast);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : dict.dashboard.listings.markSoldFailed,
      );
    } finally {
      setMarkingSold(false);
    }
  }

  async function handleDeleteListing(listingId: string) {
    try {
      await listingsApi.remove(listingId);
      setMyListings((prev) => prev.filter((item) => item.id !== listingId));
      notify.success(dict.dashboard.listings.deletedToast);
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : dict.dashboard.listings.deleteFailed;
      notify.error(message);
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
      const message =
        error instanceof ApiClientError
          ? error.message
          : dict.dashboard.listings.boostCheckoutFailed;
      notify.error(message);
    } finally {
      setCheckoutBusyId(null);
    }
  }

  async function handleConfirmPublishModal() {
    if (!publishModal) return;
    if ((publishModal.listing.images?.length ?? 0) < 1) {
      notify.error(dict.dashboard.modals.photoRequiredWarning);
      return;
    }
    setSubmittingPublishModal(true);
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
            ? dict.dashboard.listings.freeRefreshSuccess
            : dict.dashboard.listings.freePublishSuccess,
        );
        setPublishModal(null);
        void loadDashboardData();
        return;
      }

      if (res.url) {
        window.location.href = res.url;
        return;
      }

      notify.error(dict.dashboard.listings.stripeUrlMissing);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : dict.dashboard.listings.publishCheckoutFailed,
      );
    } finally {
      setSubmittingPublishModal(false);
    }
  }

  async function handleConfirmCancelSubmission() {
    if (!cancelTarget) return;
    setCancellingSubmission(true);
    try {
      const res = await listingsApi.cancelSubmission(cancelTarget.id);
      setMyListings((prev) =>
        prev.map((item) => (item.id === res.listing.id ? res.listing : item)),
      );
      setCancelTarget(null);
      notify.success(
        res.refunded && res.refundedAmount !== null
          ? fmt(dict.dashboard.listings.cancelRefundSuccess, {
              amount: res.refundedAmount.toLocaleString("tr-TR"),
              currency: res.currency ?? "TRY",
            })
          : dict.dashboard.listings.cancelSuccess,
      );
      void loadDashboardData();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : dict.dashboard.listings.cancelFailed,
      );
    } finally {
      setCancellingSubmission(false);
    }
  }

  async function handleDealerSubscribe() {
    setCheckoutBusyId("dealer-sub");
    try {
      const session = await paymentsApi.dealerSubscription();
      window.location.href = session.url;
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : dict.dashboard.billing.dealerSubFailed;
      notify.error(message);
    } finally {
      setCheckoutBusyId(null);
    }
  }

  async function handleIndividualSubscribe() {
    setCheckoutBusyId("individual-sub");
    try {
      const session = await paymentsApi.individualSubscription();
      window.location.href = session.url;
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : dict.dashboard.billing.individualSubFailed;
      notify.error(message);
    } finally {
      setCheckoutBusyId(null);
    }
  }

  async function handleConfirmCancelSubscription() {
    setSubscriptionActionBusy(true);
    try {
      const res = await paymentsApi.cancelSubscription();
      setSubscriptionSummary(res.subscription);
      setCancelSubModalOpen(false);
      notify.success(dict.dashboard.billing.cancelSubSuccess);
      try {
        const me = await authApi.me();
        setUserState(me.user);
      } catch {
        // Non-blocking
      }
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : dict.dashboard.billing.cancelSubFailed,
      );
    } finally {
      setSubscriptionActionBusy(false);
    }
  }

  async function handleResumeSubscription() {
    setSubscriptionActionBusy(true);
    try {
      const res = await paymentsApi.resumeSubscription();
      setSubscriptionSummary(res.subscription);
      notify.success(dict.dashboard.billing.resumeSubSuccess);
      try {
        const me = await authApi.me();
        setUserState(me.user);
      } catch {
        // Non-blocking
      }
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : dict.dashboard.billing.resumeSubFailed,
      );
    } finally {
      setSubscriptionActionBusy(false);
    }
  }

  async function handleProfileSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = updateProfileSchema.safeParse({
      fullName,
      phone: phone.trim() ? phone.trim() : null,
    });
    if (!parsed.success) {
      notify.error(
        parsed.error.issues[0]?.message ?? dict.dashboard.settings.profileUpdateFailed,
      );
      return;
    }

    setSavingProfile(true);
    try {
      const data = await usersApi.updateMe(parsed.data);
      setUserState(data.user);
      notify.success(dict.dashboard.settings.profileUpdatedToast);
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : dict.dashboard.settings.profileUpdateFailed;
      notify.error(message);
    } finally {
      setSavingProfile(false);
    }
  }

  if (isLoading || !user) {
    return <LoadingSpinner variant="page" label={dict.dashboard.loading} />;
  }

  const isVerifiedDealer =
    user.role === UserRole.DEALER && Boolean(user.dealerProfile?.isVerified);
  const dealerAppProfile = !isVerifiedDealer ? user.dealerProfile : null;
  const dealerProPriceTry =
    subscriptionSummary?.plan === "DEALER_PRO" || isVerifiedDealer
      ? (subscriptionSummary?.monthlyPriceTry ?? DEALER_PRO_DEFAULT_PRICE_TRY)
      : DEALER_PRO_DEFAULT_PRICE_TRY;
  const publishedCount = myListings.filter(
    (l) => l.status === ListingStatus.PUBLISHED,
  ).length;
  const featuredCount = myListings.filter((l) => l.isFeatured).length;
  const totalViews = myListings.reduce((sum, l) => sum + l.viewsCount, 0);
  const isActiveDealerPro = Boolean(
    isVerifiedDealer &&
      (subscriptionSummary?.plan === "DEALER_PRO" ||
        (user.dealerProfile?.subscriptionStatus === SubscriptionStatus.ACTIVE &&
          (!user.dealerProfile.subscriptionEndsAt ||
            new Date(user.dealerProfile.subscriptionEndsAt).getTime() >
              Date.now()))),
  );
  const isActiveIndividualPro = Boolean(
    subscriptionSummary?.plan === "INDIVIDUAL_PRO",
  );
  const hasFreePublishPerk = Boolean(
    subscriptionSummary
      ? subscriptionSummary.freePublishAvailable
      : isActiveDealerPro,
  );
  const modalPublishFee = hasFreePublishPerk ? 0 : LISTING_PUBLISH_PRICE_TRY;
  const modalBoostFee = publishIncludeBoost ? BOOST_PRICE_TRY : 0;
  const modalTotalFee = modalPublishFee + modalBoostFee;
  const effectiveSubStatus: SubscriptionStatus =
    subscriptionSummary?.status ??
    user.subscriptionStatus ??
    user.dealerProfile?.subscriptionStatus ??
    SubscriptionStatus.NONE;
  const effectiveSubEndsAt: string | null =
    subscriptionSummary?.endsAt ??
    user.subscriptionEndsAt ??
    user.dealerProfile?.subscriptionEndsAt ??
    null;
  const effectiveCancelAtPeriodEnd = Boolean(
    subscriptionSummary?.cancelAtPeriodEnd ??
      user.subscriptionCancelAtPeriodEnd,
  );
  const isSubCurrentlyActive =
    effectiveSubStatus === SubscriptionStatus.ACTIVE &&
    (!effectiveSubEndsAt || new Date(effectiveSubEndsAt).getTime() > Date.now());

  const sidebarItems: Array<{
    id: DashboardTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: "overview", label: dict.dashboard.tabs.overview, icon: LayoutDashboard },
    { id: "listings", label: dict.dashboard.tabs.listings, icon: CarFront },
    {
      id: "notifications",
      label: dict.dashboard.tabs.notifications,
      icon: Bell,
      badge: unreadCount,
    },
    { id: "billing", label: dict.dashboard.tabs.billing, icon: CreditCard },
    { id: "settings", label: dict.dashboard.tabs.settings, icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
            {isVerifiedDealer && user.dealerProfile
              ? user.dealerProfile.companyName
              : dict.dashboard.title}
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
            {fmt(dict.auth.login.welcomeToast, { name: user.fullName })}
          </h1>
        </div>
        <Link
          href="/listings/new"
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#1D4ED8]"
        >
          <Plus className="h-4 w-4" />
          {dict.dashboard.listings.postNew}
        </Link>
      </div>

      {dealerAppProfile &&
        dealerAppProfile.verificationStatus ===
          DealerVerificationStatus.PENDING && (
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-900 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-100">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1">
                <p className="font-display text-sm font-bold">
                  {dict.dealerships.applicationPendingTitle}
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-200">
                  {fmt(dict.dealerships.applicationPendingDesc, {
                    company: dealerAppProfile.companyName,
                  })}
                </p>
              </div>
            </div>
            <Link
              href="/dealerships"
              className="rounded-xl border border-amber-300 bg-white/80 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-white dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
            >
              {dict.dealerships.applicationPendingBtn}
            </Link>
          </div>
        )}

      {dealerAppProfile &&
        dealerAppProfile.verificationStatus ===
          DealerVerificationStatus.REJECTED && (
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-rose-300 bg-rose-50 p-5 text-rose-900 dark:border-rose-800 dark:bg-rose-950/35 dark:text-rose-100">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
              <div className="space-y-1.5">
                <p className="font-display text-sm font-bold">
                  {dict.dealerships.applicationRejectedTitle}
                </p>
                <p className="text-xs text-rose-800 dark:text-rose-200">
                  {fmt(dict.dealerships.applicationRejectedDesc, {
                    company: dealerAppProfile.companyName,
                  })}
                </p>
                {dealerAppProfile.rejectionReason && (
                  <p className="rounded-xl border border-rose-200 bg-white/75 px-3 py-2 text-xs font-medium text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-100">
                    &ldquo;{dealerAppProfile.rejectionReason}&rdquo;
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setResubmitDealerModalOpen(true)}
              className="shrink-0 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
            >
              {dict.dealerships.applicationRejectedBtn}
            </button>
          </div>
        )}

      <div className="flex flex-col gap-8 lg:flex-row">
        {/* Left Sidebar */}
        <aside className="w-full shrink-0 lg:w-64">
          <nav
            aria-label="Dashboard sections"
            className="flex flex-row gap-1.5 overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-2 lg:flex-col dark:border-[#334155] dark:bg-[#1E293B]"
          >
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "bg-[#2563EB] text-white"
                      : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:bg-[#334155]/60 dark:hover:text-white"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        active
                          ? "bg-white text-[#2563EB]"
                          : "bg-rose-600 text-white"
                      }`}
                    >
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <div className="min-w-0 flex-1 space-y-6">
          {/* OVERVIEW TAB */}
          {activeTab === "overview" && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 dark:border-[#334155] dark:bg-[#1E293B]">
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dashboard.stats.totalListings}
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-[#0F172A] dark:text-white">
                    {myListings.length}
                  </p>
                  <p className="mt-1 text-xs text-[#10B981]">
                    {publishedCount} {dict.dashboard.stats.published.toLowerCase()}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 dark:border-[#334155] dark:bg-[#1E293B]">
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dashboard.stats.featured}
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-[#0F172A] dark:text-white">
                    {featuredCount}
                  </p>
                  <p className="mt-1 text-xs text-[#F59E0B]">
                    {dict.common.active}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 dark:border-[#334155] dark:bg-[#1E293B]">
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dashboard.stats.totalViews}
                  </p>
                  <p className="mt-2 font-display text-3xl font-extrabold text-[#0F172A] dark:text-white">
                    {totalViews}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dashboard.tabs.listings}
                  </p>
                </div>
              </div>

              {isVerifiedDealer && user.dealerProfile && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2563EB]/10 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]">
                      <Building2 className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-base font-bold text-[#0F172A] dark:text-white">
                          {user.dealerProfile.companyName}
                        </h2>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-xs font-semibold text-[#059669] dark:text-[#34D399]">
                          <BadgeCheck className="h-3.5 w-3.5" />
                          {dict.common.verified}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {dict.dashboard.overview.planLabel}:{" "}
                        {getSubscriptionStatusLabel(
                          user.dealerProfile.subscriptionStatus,
                          language,
                        )}
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/dealerships/my"
                    className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:text-white dark:hover:bg-[#334155]"
                  >
                    {dict.dealerships.manageDealerBtn}
                  </Link>
                </div>
              )}

              <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                    {dict.dashboard.overview.recentListings}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("listings")}
                    className="text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                  >
                    {dict.dashboard.overview.viewAll}
                  </button>
                </div>
                {loadingData ? (
                  <LoadingSpinner
                    variant="section"
                    size="sm"
                    label={dict.common.loading}
                    className="py-6"
                  />
                ) : myListings.length === 0 ? (
                  <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dashboard.overview.emptyDesc}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {myListings.slice(0, 4).map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#334155] dark:bg-[#0B1120]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[#0F172A] dark:text-white">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                            {formatPrice(item.price, item.currency)} ·{" "}
                            {formatMileage(item.mileage)}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadgeClass(item.status)}`}
                        >
                          {getListingStatusLabel(item.status, language)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* MY LISTINGS TAB */}
          {activeTab === "listings" && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
              <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
                {dict.dashboard.listings.title}
              </h2>
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                {dict.dashboard.listings.subtitle}
              </p>

              {loadingData ? (
                <LoadingSpinner
                  variant="section"
                  label={dict.common.loading}
                  className="mt-4"
                />
              ) : myListings.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-[#CBD5E1] p-10 text-center dark:border-[#334155]">
                  <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dashboard.listings.emptyDesc}
                  </p>
                  <Link
                    href="/listings/new"
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                    {dict.dashboard.overview.createFirst}
                  </Link>
                </div>
              ) : (
                <div className="mt-6 space-y-4">
                  {myListings.map((item) => {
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
                              {dict.home.noPhoto}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeClass(item.status)}`}
                            >
                              {getListingStatusLabel(item.status, language)}
                            </span>
                            {item.isFeatured && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-2.5 py-0.5 text-[11px] font-bold text-slate-950">
                                <Sparkles className="h-3 w-3" />
                                {dict.dashboard.listings.featuredBadge}
                                {item.featuredUntil
                                  ? ` · ${formatRemainingDays(item.featuredUntil, language)}`
                                  : ""}
                              </span>
                            )}
                            {item.status === ListingStatus.PENDING &&
                              item.pendingFeaturedBoost && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#B45309] dark:text-[#FBBF24]">
                                  <Sparkles className="h-3 w-3" />
                                  {dict.dashboard.listings.boostQueued}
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
                            {fmt(dict.listingDetail.viewsCount, {
                              count: item.viewsCount,
                            })}
                          </p>
                          {item.status === ListingStatus.PUBLISHED &&
                            item.expiresAt && (
                              <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-[#2563EB] dark:text-[#60A5FA]" />
                                  {fmt(dict.dashboard.listings.expiresIn, {
                                    remaining: `${formatDate(item.expiresAt, language)} (${formatRemainingDays(item.expiresAt, language)})`,
                                  })}
                                </span>
                                {item.isFeatured && item.featuredUntil && (
                                  <span className="text-[#B45309] dark:text-[#FBBF24]">
                                    · {dict.common.featured}:{" "}
                                    {formatDate(item.featuredUntil, language)}
                                  </span>
                                )}
                              </p>
                            )}
                          {item.status === ListingStatus.EXPIRED && (
                            <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              {dict.common.expired}
                            </p>
                          )}
                          {item.status === ListingStatus.DRAFT &&
                            item.rejectionReason && (
                              <div className="mt-2.5 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs sm:flex-row sm:items-start sm:justify-between dark:border-amber-900/60 dark:bg-amber-950/30">
                                <div className="flex items-start gap-2">
                                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                                  <div>
                                    <p className="font-bold text-amber-900 dark:text-amber-300">
                                      {dict.dashboard.listings.rejectionReasonPrefix}
                                    </p>
                                    <p className="mt-0.5 text-amber-800 dark:text-amber-200">
                                      {item.rejectionReason}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  className="shrink-0 rounded-lg bg-amber-600 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-amber-700"
                                >
                                  {dict.dashboard.listings.editBtn}
                                </button>
                              </div>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/listings/${item.slug}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            {dict.dashboard.listings.viewBtn}
                          </Link>
                          <button
                            type="button"
                            disabled={
                              item.status === ListingStatus.PENDING ||
                              item.status === ListingStatus.SOLD
                            }
                            title={
                              item.status === ListingStatus.PENDING
                                ? dict.dashboard.listings.cannotEditPending
                                : item.status === ListingStatus.SOLD
                                  ? dict.dashboard.listings.cannotEditSold
                                  : dict.dashboard.listings.editBtn
                            }
                            onClick={() => openEditModal(item)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            {dict.dashboard.listings.editBtn}
                          </button>
                          {item.status === ListingStatus.PUBLISHED && (
                            <button
                              type="button"
                              onClick={() => setSoldTarget(item)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF] px-3 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] dark:border-[#60A5FA]/30 dark:bg-[#2563EB]/15 dark:text-[#93C5FD]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {dict.dashboard.listings.markSoldBtn}
                            </button>
                          )}
                          {item.status === ListingStatus.DRAFT && (
                            <button
                              type="button"
                              onClick={() => {
                                setPublishIncludeBoost(false);
                                setPublishModal({
                                  listing: item,
                                  mode: "publish",
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                            >
                              <Send className="h-3.5 w-3.5" />
                              {dict.dashboard.listings.publishBtn}
                            </button>
                          )}
                          {item.status === ListingStatus.PENDING && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(item)}
                              className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              {dict.dashboard.listings.cancelSubmissionBtn}
                            </button>
                          )}
                          {item.status === ListingStatus.EXPIRED && (
                            <button
                              type="button"
                              onClick={() => {
                                setPublishIncludeBoost(false);
                                setPublishModal({
                                  listing: item,
                                  mode: "refresh",
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              {dict.dashboard.listings.refreshBtn}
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
                                  ? dict.dashboard.listings.startingCheckout
                                  : `${dict.dashboard.listings.boostBtn} (₺${BOOST_PRICE_TRY})`}
                              </button>
                            )}
                          <button
                            type="button"
                            aria-label={dict.dashboard.listings.deleteBtn}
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
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === "notifications" && (
            <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#1E293B]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] p-6 dark:border-[#334155]">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
                    {dict.dashboard.notifications.title}
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dashboard.notifications.subtitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={unreadCount === 0}
                    onClick={async () => {
                      await markAllAsRead();
                      void loadNotificationsTab();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F1F5F9] disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white dark:hover:bg-[#334155]"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    {dict.dashboard.notifications.markAllRead}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await clearReadNotifications();
                      void loadNotificationsTab();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#475569] transition hover:bg-rose-50 hover:text-rose-600 dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#CBD5E1] dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {dict.dashboard.notifications.clearRead}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-6 py-3 dark:border-[#334155]">
                <button
                  type="button"
                  onClick={() => {
                    setNotificationUnreadOnly(false);
                    setNotificationPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    !notificationUnreadOnly
                      ? "bg-[#2563EB] text-white"
                      : "bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A] dark:bg-[#0B1120] dark:text-[#CBD5E1]"
                  }`}
                >
                  {dict.dashboard.notifications.allTab}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotificationUnreadOnly(true);
                    setNotificationPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    notificationUnreadOnly
                      ? "bg-[#2563EB] text-white"
                      : "bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A] dark:bg-[#0B1120] dark:text-[#CBD5E1]"
                  }`}
                >
                  {dict.dashboard.notifications.unreadTab}{" "}
                  {unreadCount > 0 ? `(${unreadCount})` : ""}
                </button>
              </div>

              {loadingNotifications ? (
                <LoadingSpinner
                  variant="section"
                  label={dict.notifications.loading}
                  className="py-12"
                />
              ) : notificationItems.length === 0 ? (
                <div className="p-12 text-center">
                  <Bell className="mx-auto h-8 w-8 text-[#94A3B8]" />
                  <p className="mt-3 font-display text-base font-bold text-[#0F172A] dark:text-white">
                    {notificationUnreadOnly
                      ? dict.dashboard.notifications.emptyUnread
                      : dict.dashboard.notifications.emptyTitle}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dashboard.notifications.emptyDesc}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#E2E8F0] dark:divide-[#334155]">
                  {notificationItems.map((item) => {
                    const rejectionReason =
                      typeof item.metadata?.rejectionReason === "string"
                        ? item.metadata.rejectionReason
                        : null;
                    const Icon =
                      item.type === NotificationType.LISTING_APPROVED ||
                      item.type === NotificationType.DEALER_APPROVED
                        ? CheckCircle2
                        : item.type === NotificationType.LISTING_REJECTED ||
                            item.type === NotificationType.DEALER_REJECTED ||
                            item.type ===
                              NotificationType.DEALER_VERIFICATION_REVOKED ||
                            item.type ===
                              NotificationType.SUBSCRIPTION_PAYMENT_FAILED
                          ? AlertTriangle
                          : item.type === NotificationType.LISTING_DELETED
                            ? Trash2
                            : item.type === NotificationType.LISTING_CANCELLED ||
                                item.type ===
                                  NotificationType.SUBSCRIPTION_CANCELLED ||
                                item.type ===
                                  NotificationType.SUBSCRIPTION_EXPIRED
                              ? RotateCcw
                              : item.type === NotificationType.DEALER_UPGRADED
                                ? Building2
                                : item.type ===
                                      NotificationType.SUBSCRIPTION_RENEWED
                                  ? CreditCard
                                  : item.type ===
                                        NotificationType.LISTING_BOOSTED ||
                                      item.type ===
                                        NotificationType.LISTING_BOOST_EXPIRED
                                    ? Sparkles
                                    : Clock;
                    const iconStyle =
                      item.type === NotificationType.LISTING_APPROVED ||
                      item.type === NotificationType.DEALER_APPROVED ||
                      item.type === NotificationType.SUBSCRIPTION_RENEWED
                        ? "bg-[#10B981]/15 text-[#059669] dark:text-[#34D399]"
                        : item.type === NotificationType.LISTING_REJECTED ||
                            item.type === NotificationType.DEALER_REJECTED ||
                            item.type ===
                              NotificationType.DEALER_VERIFICATION_REVOKED ||
                            item.type === NotificationType.LISTING_BOOST_EXPIRED
                          ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400"
                          : item.type === NotificationType.LISTING_DELETED ||
                              item.type === NotificationType.LISTING_EXPIRED ||
                              item.type ===
                                NotificationType.SUBSCRIPTION_PAYMENT_FAILED
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400"
                            : item.type === NotificationType.LISTING_BOOSTED
                              ? "bg-[#F59E0B]/20 text-[#B45309] dark:text-[#FBBF24]"
                              : item.type ===
                                    NotificationType.LISTING_CANCELLED ||
                                  item.type ===
                                    NotificationType.SUBSCRIPTION_CANCELLED ||
                                  item.type ===
                                    NotificationType.SUBSCRIPTION_EXPIRED
                                ? "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                : "bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]";

                    return (
                      <li
                        key={item.id}
                        className={`flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-start sm:justify-between ${
                          item.isRead
                            ? ""
                            : "bg-[#EFF6FF]/50 dark:bg-[#2563EB]/5"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            if (!item.isRead) {
                              await markAsRead(item.id);
                              setNotificationItems((prev) =>
                                notificationUnreadOnly
                                  ? prev.filter((n) => n.id !== item.id)
                                  : prev.map((n) =>
                                      n.id === item.id
                                        ? {
                                            ...n,
                                            isRead: true,
                                            readAt: new Date().toISOString(),
                                          }
                                        : n,
                                    ),
                              );
                            }
                            setSelectedNotification({
                              ...item,
                              isRead: true,
                              readAt: item.readAt ?? new Date().toISOString(),
                            });
                          }}
                          className="flex min-w-0 flex-1 items-start gap-3 text-left"
                        >
                          <span
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}
                          >
                            <Icon className="h-4.5 w-4.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold text-[#0F172A] dark:text-white">
                                {item.title}
                              </p>
                              {!item.isRead && (
                                <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-xs text-[#475569] dark:text-[#CBD5E1]">
                              {item.message}
                            </p>
                            {(item.type === NotificationType.LISTING_REJECTED ||
                              item.type === NotificationType.DEALER_REJECTED) &&
                              rejectionReason && (
                                <div className="mt-2 line-clamp-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                                  &ldquo;{rejectionReason}&rdquo;
                                </div>
                              )}
                            <p className="mt-1.5 text-[11px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                              {formatRelativeTime(item.createdAt, language)} ·{" "}
                              {dict.dashboard.notifications.viewDetails}
                            </p>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-start">
                          {!item.isRead && (
                            <button
                              type="button"
                              onClick={async () => {
                                await markAsRead(item.id);
                                setNotificationItems((prev) =>
                                  notificationUnreadOnly
                                    ? prev.filter((n) => n.id !== item.id)
                                    : prev.map((n) =>
                                        n.id === item.id
                                          ? {
                                              ...n,
                                              isRead: true,
                                              readAt: new Date().toISOString(),
                                            }
                                          : n,
                                      ),
                                );
                              }}
                              className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-[#EFF6FF] dark:border-[#334155] dark:text-[#60A5FA]"
                            >
                              Mark read
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="Delete notification"
                            onClick={async () => {
                              await removeNotification(item.id);
                              setNotificationItems((prev) =>
                                prev.filter((n) => n.id !== item.id),
                              );
                            }}
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-rose-50 hover:text-rose-600 dark:text-[#94A3B8] dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <PaginationControls
                pagination={notificationPagination}
                disabled={loadingNotifications}
                onPageChange={setNotificationPage}
              />
            </div>
          )}

          {/* BILLING TAB */}
          {activeTab === "billing" && (
            <div className="space-y-6">
              {isVerifiedDealer && user.dealerProfile ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                          {dict.dashboard.billing.dealerProTitle}
                        </p>
                        <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]">
                          ₺{dealerProPriceTry.toLocaleString("tr-TR")}{" "}
                          {dict.common.currencyTry} {dict.common.perMonth}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
                          {getSubscriptionStatusLabel(effectiveSubStatus, language)}
                        </h2>
                        {isSubCurrentlyActive && effectiveCancelAtPeriodEnd && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                            {dict.dashboard.billing.cancelsAtPeriodEnd}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {dict.dashboard.billing.dealerProDesc}
                      </p>
                      {effectiveSubEndsAt && isSubCurrentlyActive && (
                        <p className="text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                          {effectiveCancelAtPeriodEnd
                            ? fmt(dict.dashboard.billing.endsOn, {
                                date: formatDate(effectiveSubEndsAt, language),
                              })
                            : fmt(dict.dashboard.billing.renewsOn, {
                                date: formatDate(effectiveSubEndsAt, language),
                              })}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isSubCurrentlyActive ? (
                        <button
                          type="button"
                          disabled={checkoutBusyId === "dealer-sub"}
                          onClick={() => void handleDealerSubscribe()}
                          className="rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                        >
                          {checkoutBusyId === "dealer-sub"
                            ? dict.dashboard.billing.startingCheckout
                            : effectiveSubStatus === SubscriptionStatus.NONE
                              ? fmt(dict.dashboard.billing.upgradeDealerPro, {
                                  price: dealerProPriceTry.toLocaleString("tr-TR"),
                                })
                              : fmt(dict.dashboard.billing.resubscribe, {
                                  price: dealerProPriceTry.toLocaleString("tr-TR"),
                                })}
                        </button>
                      ) : effectiveCancelAtPeriodEnd ? (
                        <button
                          type="button"
                          disabled={subscriptionActionBusy}
                          onClick={() => void handleResumeSubscription()}
                          className="rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                        >
                          {subscriptionActionBusy
                            ? dict.dashboard.billing.updating
                            : dict.dashboard.billing.resumeAutoRenewal}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={subscriptionActionBusy}
                          onClick={() => setCancelSubModalOpen(true)}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                        >
                          {dict.dashboard.billing.cancelAutoRenewal}
                        </button>
                      )}
                    </div>
                  </div>

                  {effectiveSubStatus === SubscriptionStatus.PAST_DUE && (
                    <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      <p>{dict.dashboard.billing.pastDueWarning}</p>
                    </div>
                  )}
                </div>
              ) : user.role === UserRole.INDIVIDUAL ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                          {dict.dashboard.billing.individualProTitle}
                        </p>
                        <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]">
                          ₺{INDIVIDUAL_PRO_PRICE_TRY} {dict.common.currencyTry}{" "}
                          {dict.common.perMonth}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
                          {getSubscriptionStatusLabel(effectiveSubStatus, language)}
                        </h2>
                        {isSubCurrentlyActive && effectiveCancelAtPeriodEnd && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                            {dict.dashboard.billing.cancelsAtPeriodEnd}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {fmt(dict.dashboard.billing.individualProDesc, {
                          limit: INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT,
                        })}
                      </p>
                      {isSubCurrentlyActive && subscriptionSummary && (
                        <p className="text-xs font-semibold text-[#0F172A] dark:text-white">
                          {fmt(dict.dashboard.billing.slotsUsed, {
                            used: Math.min(
                              subscriptionSummary.activeListingsUsed,
                              INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT,
                            ),
                            limit: INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT,
                          })}
                        </p>
                      )}
                      {effectiveSubEndsAt && isSubCurrentlyActive && (
                        <p className="text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                          {effectiveCancelAtPeriodEnd
                            ? fmt(dict.dashboard.billing.endsOn, {
                                date: formatDate(effectiveSubEndsAt, language),
                              })
                            : fmt(dict.dashboard.billing.renewsOn, {
                                date: formatDate(effectiveSubEndsAt, language),
                              })}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isSubCurrentlyActive ? (
                        <button
                          type="button"
                          disabled={checkoutBusyId === "individual-sub"}
                          onClick={() => void handleIndividualSubscribe()}
                          className="rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                        >
                          {checkoutBusyId === "individual-sub"
                            ? dict.dashboard.billing.startingCheckout
                            : effectiveSubStatus === SubscriptionStatus.NONE
                              ? fmt(dict.dashboard.billing.upgradeIndividualPro, {
                                  price: INDIVIDUAL_PRO_PRICE_TRY,
                                })
                              : fmt(dict.dashboard.billing.resubscribe, {
                                  price: INDIVIDUAL_PRO_PRICE_TRY,
                                })}
                        </button>
                      ) : effectiveCancelAtPeriodEnd ? (
                        <button
                          type="button"
                          disabled={subscriptionActionBusy}
                          onClick={() => void handleResumeSubscription()}
                          className="rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                        >
                          {subscriptionActionBusy
                            ? dict.dashboard.billing.updating
                            : dict.dashboard.billing.resumeAutoRenewal}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={subscriptionActionBusy}
                          onClick={() => setCancelSubModalOpen(true)}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                        >
                          {dict.dashboard.billing.cancelAutoRenewal}
                        </button>
                      )}
                    </div>
                  </div>

                  {effectiveSubStatus === SubscriptionStatus.PAST_DUE && (
                    <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      <p>{dict.dashboard.billing.pastDueWarning}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
                  <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                    {dict.dashboard.billing.payPerAdvertTitle}
                  </h2>
                  <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
                    {fmt(dict.dashboard.billing.payPerAdvertDesc, {
                      publishPrice: LISTING_PUBLISH_PRICE_TRY,
                      duration: LISTING_DURATION_DAYS,
                      boostDuration: BOOST_DURATION_DAYS,
                      boostPrice: BOOST_PRICE_TRY,
                    })}
                  </p>
                </div>
              )}

              <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
                <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  {dict.dashboard.billing.paymentHistory}
                </h2>
                {payments.length === 0 ? (
                  <p className="mt-4 text-sm text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dashboard.billing.noPayments}
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E2E8F0] text-xs uppercase text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                        <tr>
                          <th className="py-2.5 pr-4">{dict.dashboard.billing.colDate}</th>
                          <th className="py-2.5 pr-4">{dict.dashboard.billing.colType}</th>
                          <th className="py-2.5 pr-4">{dict.dashboard.billing.colListing}</th>
                          <th className="py-2.5 pr-4">{dict.dashboard.billing.colAmount}</th>
                          <th className="py-2.5">{dict.dashboard.billing.colStatus}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#334155]">
                        {payments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-3 pr-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                              {formatDate(p.createdAt, language)}
                            </td>
                            <td className="py-3 pr-4 font-medium text-[#0F172A] dark:text-white">
                              {getPaymentTypeLabel(p.type, language)}
                            </td>
                            <td className="py-3 pr-4 text-xs text-[#475569] dark:text-[#CBD5E1]">
                              {p.listingTitle ?? "—"}
                            </td>
                            <td className="py-3 pr-4 font-semibold text-[#0F172A] dark:text-white">
                              {formatPrice(p.amount, p.currency)}
                            </td>
                            <td className="py-3 text-xs font-semibold">
                              {getPaymentStatusLabel(p.status, language)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PROFILE & SETTINGS TAB */}
          {activeTab === "settings" && (
            <div className="space-y-6">
              {/* Light Mode / Dark Mode Visual Cards */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
                <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  {dict.dashboard.settings.appearanceTitle}
                </h2>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {dict.dashboard.settings.appearanceDesc}
                </p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void updateTheme(ThemePreference.LIGHT)}
                    className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                      theme === ThemePreference.LIGHT
                        ? "border-[#2563EB] bg-[#EFF6FF]/60 dark:bg-[#2563EB]/10"
                        : "border-[#E2E8F0] hover:border-[#CBD5E1] dark:border-[#334155]"
                    }`}
                  >
                    <div className="mb-3 flex w-full items-center justify-between">
                      <span className="inline-flex items-center gap-2 font-display text-sm font-bold text-[#0F172A] dark:text-white">
                        <Sun className="h-4 w-4 text-[#F59E0B]" />
                        {dict.dashboard.settings.lightMode}
                      </span>
                      {theme === ThemePreference.LIGHT && (
                        <span className="rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold text-white">
                          {dict.common.active}
                        </span>
                      )}
                    </div>
                    <div className="w-full space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                      <div className="h-2.5 w-2/3 rounded bg-[#CBD5E1]" />
                      <div className="h-6 w-full rounded bg-[#FFFFFF] shadow-2xs" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void updateTheme(ThemePreference.DARK)}
                    className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                      theme === ThemePreference.DARK
                        ? "border-[#2563EB] bg-[#EFF6FF]/60 dark:bg-[#2563EB]/15"
                        : "border-[#E2E8F0] hover:border-[#CBD5E1] dark:border-[#334155]"
                    }`}
                  >
                    <div className="mb-3 flex w-full items-center justify-between">
                      <span className="inline-flex items-center gap-2 font-display text-sm font-bold text-[#0F172A] dark:text-white">
                        <Moon className="h-4 w-4 text-[#60A5FA]" />
                        {dict.dashboard.settings.darkMode}
                      </span>
                      {theme === ThemePreference.DARK && (
                        <span className="rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold text-white">
                          {dict.common.active}
                        </span>
                      )}
                    </div>
                    <div className="w-full space-y-2 rounded-xl border border-[#334155] bg-[#0B1120] p-3">
                      <div className="h-2.5 w-2/3 rounded bg-[#475569]" />
                      <div className="h-6 w-full rounded bg-[#1E293B]" />
                    </div>
                  </button>
                </div>
              </div>

              {/* Language Preference Cards */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
                <div className="flex items-center gap-2">
                  <Languages className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" />
                  <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                    {dict.language.title}
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {dict.language.description}
                </p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    data-testid="language-option-en"
                    aria-pressed={language === LanguagePreference.EN}
                    onClick={() => void updateLanguage(LanguagePreference.EN)}
                    className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                      language === LanguagePreference.EN
                        ? "border-[#2563EB] bg-[#EFF6FF]/60 dark:bg-[#2563EB]/10"
                        : "border-[#E2E8F0] hover:border-[#CBD5E1] dark:border-[#334155]"
                    }`}
                  >
                    <div className="mb-2 flex w-full items-center justify-between">
                      <span className="inline-flex items-center gap-2.5 font-display text-sm font-bold text-[#0F172A] dark:text-white">
                        <span
                          aria-hidden="true"
                          data-testid="flag-en"
                          className="inline-flex h-5 w-7 shrink-0 overflow-hidden rounded-[4px] border border-black/10 shadow-2xs dark:border-white/15"
                        >
                          <svg
                            viewBox="0 0 60 30"
                            className="h-full w-full"
                            preserveAspectRatio="xMidYMid slice"
                          >
                            <clipPath id="mb-flag-uk-clip">
                              <rect width="60" height="30" />
                            </clipPath>
                            <g clipPath="url(#mb-flag-uk-clip)">
                              <rect width="60" height="30" fill="#012169" />
                              <path
                                d="M0,0 L60,30 M60,0 L0,30"
                                stroke="#FFFFFF"
                                strokeWidth="6"
                              />
                              <path
                                d="M0,0 L60,30 M60,0 L0,30"
                                stroke="#C8102E"
                                strokeWidth="4"
                              />
                              <path
                                d="M30,0 V30 M0,15 H60"
                                stroke="#FFFFFF"
                                strokeWidth="10"
                              />
                              <path
                                d="M30,0 V30 M0,15 H60"
                                stroke="#C8102E"
                                strokeWidth="6"
                              />
                            </g>
                          </svg>
                        </span>
                        {dict.language.englishName}
                      </span>
                      {language === LanguagePreference.EN && (
                        <span className="rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold text-white">
                          {dict.common.active}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {dict.language.englishSubtitle}
                    </p>
                  </button>

                  <button
                    type="button"
                    data-testid="language-option-tr"
                    aria-pressed={language === LanguagePreference.TR}
                    onClick={() => void updateLanguage(LanguagePreference.TR)}
                    className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                      language === LanguagePreference.TR
                        ? "border-[#2563EB] bg-[#EFF6FF]/60 dark:bg-[#2563EB]/15"
                        : "border-[#E2E8F0] hover:border-[#CBD5E1] dark:border-[#334155]"
                    }`}
                  >
                    <div className="mb-2 flex w-full items-center justify-between">
                      <span className="inline-flex items-center gap-2.5 font-display text-sm font-bold text-[#0F172A] dark:text-white">
                        <span
                          aria-hidden="true"
                          data-testid="flag-tr"
                          className="inline-flex h-5 w-7 shrink-0 overflow-hidden rounded-[4px] border border-black/10 shadow-2xs dark:border-white/15"
                        >
                          <svg
                            viewBox="0 0 1200 800"
                            className="h-full w-full"
                            preserveAspectRatio="xMidYMid slice"
                          >
                            <rect width="1200" height="800" fill="#E30A17" />
                            <circle cx="425" cy="400" r="200" fill="#FFFFFF" />
                            <circle cx="475" cy="400" r="160" fill="#E30A17" />
                            <polygon
                              fill="#FFFFFF"
                              points="0,-100 22.45,-30.9 95.11,-30.9 36.33,11.8 58.78,80.9 0,38.2 -58.78,80.9 -36.33,11.8 -95.11,-30.9 -22.45,-30.9"
                              transform="translate(700 400) rotate(-18)"
                            />
                          </svg>
                        </span>
                        {dict.language.turkishName}
                      </span>
                      {language === LanguagePreference.TR && (
                        <span className="rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold text-white">
                          {dict.common.active}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {dict.language.turkishSubtitle}
                    </p>
                  </button>
                </div>
              </div>

              {/* Account Profile Form */}
              <form
                onSubmit={handleProfileSubmit}
                className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]"
              >
                <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  {dict.dashboard.settings.personalTitle}
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {dict.dashboard.settings.fullName}
                    </label>
                    <input
                      type="text"
                      minLength={FIELD_LIMITS.fullName.min}
                      maxLength={FIELD_LIMITS.fullName.max}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {dict.dashboard.settings.phone}
                    </label>
                    <input
                      type="tel"
                      minLength={FIELD_LIMITS.phone.min}
                      maxLength={FIELD_LIMITS.phone.max}
                      value={phone}
                      onChange={(e) => setPhone(sanitizePhone(e.target.value))}
                      placeholder="+90 532 111 22 33"
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {savingProfile && (
                    <LoadingSpinner
                      size="xs"
                      tone="inverse"
                      srLabel={dict.common.saving}
                    />
                  )}
                  {savingProfile
                    ? dict.common.saving
                    : dict.dashboard.settings.saveAccountBtn}
                </button>
              </form>

              {/* Dealership Settings Link Card (Verified DEALER only) */}
              {isVerifiedDealer && user.dealerProfile && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2563EB]/10 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]">
                      <Building2 className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                          {dict.dashboard.settings.manageDealerLinkTitle}
                        </h2>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#059669] dark:text-[#34D399]">
                          <BadgeCheck className="h-3.5 w-3.5" />
                          {dict.common.verified}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {user.dealerProfile.companyName} ·{" "}
                        {fmt(dict.dashboard.settings.taxNo, {
                          tax: user.dealerProfile.taxNumber,
                        })}
                      </p>
                      <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {dict.dashboard.settings.manageDealerLinkDesc}
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/dealerships/my"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                  >
                    {dict.dashboard.settings.manageDealerLinkBtn}
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Detailed Edit Listing Modal */}
      <EditListingModal
        listing={editingListing}
        initialSection={editInitialSection}
        onClose={() => setEditingListing(null)}
        onUpdated={(updated) =>
          setMyListings((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item)),
          )
        }
      />

      {/* Detailed Notification Modal */}
      <NotificationDetailModal
        notification={selectedNotification}
        onClose={() => setSelectedNotification(null)}
        onNavigate={handleNotificationNavigate}
        onDelete={async (id) => {
          await removeNotification(id);
          setNotificationItems((prev) => prev.filter((n) => n.id !== id));
        }}
      />

      {/* Mark as Sold Confirmation Modal */}
      <ConfirmModal
        open={Boolean(soldTarget)}
        title={dict.dashboard.modals.markSoldTitle}
        description={
          soldTarget
            ? fmt(dict.dashboard.modals.markSoldDesc, {
                title: soldTarget.title,
              })
            : ""
        }
        confirmLabel={dict.dashboard.modals.markSoldConfirm}
        busy={markingSold}
        onConfirm={() => void handleConfirmMarkSold()}
        onCancel={() => {
          if (!markingSold) setSoldTarget(null);
        }}
      />

      {/* Publish / Refresh Advert Modal */}
      {publishModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            publishModal.mode === "refresh"
              ? dict.dashboard.modals.refreshTitle
              : dict.dashboard.modals.publishTitle
          }
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => {
              if (!submittingPublishModal) setPublishModal(null);
            }}
          />
          <div className="relative z-10 w-full max-w-lg space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  {publishModal.mode === "refresh"
                    ? dict.dashboard.modals.refreshTitle
                    : dict.dashboard.modals.publishTitle}
                </h3>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {publishModal.listing.title}
                </p>
              </div>
              <button
                type="button"
                disabled={submittingPublishModal}
                onClick={() => setPublishModal(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#334155]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF] p-4 text-xs text-[#334155] dark:border-[#60A5FA]/30 dark:bg-[#0B1120] dark:text-[#CBD5E1]">
              {hasFreePublishPerk
                ? fmt(dict.dashboard.modals.publishFreeInfo, {
                    plan: isActiveDealerPro
                      ? dict.dashboard.overview.dealerProPlan
                      : dict.dashboard.overview.individualProPlan,
                    slots:
                      isActiveIndividualPro && subscriptionSummary
                        ? fmt(dict.dashboard.modals.slotsUsedInline, {
                            used: subscriptionSummary.activeListingsUsed,
                            limit:
                              subscriptionSummary.freePublishQuota ??
                              INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT,
                          })
                        : "",
                    days: LISTING_DURATION_DAYS,
                  })
                : `${
                    isActiveIndividualPro
                      ? fmt(dict.dashboard.modals.quotaExhaustedNote, {
                          limit:
                            subscriptionSummary?.freePublishQuota ??
                            INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT,
                        })
                      : ""
                  }${fmt(dict.dashboard.modals.publishPaidInfo, {
                    price: LISTING_PUBLISH_PRICE_TRY,
                    days: LISTING_DURATION_DAYS,
                  })}`}
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-[#F59E0B]/40 bg-[#FFFBEB] p-4 transition hover:border-[#F59E0B] dark:bg-[#F59E0B]/10">
              <input
                type="checkbox"
                checked={publishIncludeBoost}
                onChange={(e) => setPublishIncludeBoost(e.target.checked)}
                className="mt-0.5 h-4.5 w-4.5 rounded border-[#F59E0B] text-[#F59E0B] focus:ring-[#F59E0B]"
              />
              <div className="flex-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-white">
                    <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" />
                    {dict.dashboard.modals.boostAddonTitle}
                  </span>
                  <span className="font-extrabold text-[#B45309] dark:text-[#FBBF24]">
                    +₺{BOOST_PRICE_TRY} TRY
                  </span>
                </div>
                <p className="mt-1 text-[#475569] dark:text-[#CBD5E1]">
                  {fmt(dict.dashboard.modals.boostAddonDesc, {
                    boostDays: BOOST_DURATION_DAYS,
                    totalDays: LISTING_DURATION_DAYS + BOOST_DURATION_DAYS,
                  })}
                </p>
              </div>
            </label>

            <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm dark:border-[#334155] dark:bg-[#0B1120]">
              <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {dict.dashboard.modals.totalDueToday}
              </span>
              <span className="font-display text-lg font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                ₺{modalTotalFee} TRY
              </span>
            </div>

            {(publishModal.listing.images?.length ?? 0) < 1 && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/35 dark:text-rose-200"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <p className="font-semibold">
                    {dict.dashboard.modals.photoRequiredWarning}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const target = publishModal.listing;
                    setPublishModal(null);
                    openEditModal(target, 3);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                >
                  {dict.dashboard.modals.addPhotosBtn}
                </button>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submittingPublishModal}
                onClick={() => setPublishModal(null)}
                className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold dark:border-[#334155]"
              >
                {dict.common.cancel}
              </button>
              <button
                type="button"
                disabled={
                  submittingPublishModal ||
                  (publishModal.listing.images?.length ?? 0) < 1
                }
                onClick={() => void handleConfirmPublishModal()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-5 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {submittingPublishModal && (
                  <LoadingSpinner
                    size="xs"
                    tone="inverse"
                    srLabel={dict.listingForm.submitting}
                  />
                )}
                {modalTotalFee === 0
                  ? publishModal.mode === "refresh"
                    ? dict.dashboard.modals.submitRefreshFree
                    : dict.dashboard.modals.submitPublishFree
                  : publishModal.mode === "refresh"
                    ? fmt(dict.dashboard.modals.payAndRefresh, {
                        amount: modalTotalFee,
                      })
                    : fmt(dict.dashboard.modals.payAndPublish, {
                        amount: modalTotalFee,
                      })}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel & Refund Pending Submission Modal */}
      <ConfirmModal
        open={Boolean(cancelTarget)}
        title={dict.dashboard.modals.cancelSubTitle}
        description={
          cancelTarget
            ? fmt(dict.dashboard.modals.cancelSubDesc, {
                title: cancelTarget.title,
              })
            : ""
        }
        confirmLabel={dict.dashboard.modals.cancelSubConfirm}
        tone="danger"
        busy={cancellingSubmission}
        onConfirm={() => void handleConfirmCancelSubmission()}
        onCancel={() => {
          if (!cancellingSubmission) setCancelTarget(null);
        }}
      />

      {/* Cancel Subscription Auto-Renewal Modal */}
      <ConfirmModal
        open={cancelSubModalOpen}
        title={dict.dashboard.modals.cancelRenewalTitle}
        description={fmt(dict.dashboard.modals.cancelRenewalDesc, {
          plan: isVerifiedDealer
            ? dict.dashboard.overview.dealerProPlan
            : dict.dashboard.overview.individualProPlan,
          date: effectiveSubEndsAt
            ? formatDate(effectiveSubEndsAt, language)
            : dict.dashboard.modals.endOfPaidMonth,
        })}
        confirmLabel={dict.dashboard.modals.cancelRenewalConfirm}
        tone="danger"
        busy={subscriptionActionBusy}
        onConfirm={() => void handleConfirmCancelSubscription()}
        onCancel={() => {
          if (!subscriptionActionBusy) setCancelSubModalOpen(false);
        }}
      />

      {/* Edit & Resubmit Dealership Application Modal */}
      <DealerApplicationModal
        open={resubmitDealerModalOpen}
        mode="resubmit"
        onClose={() => setResubmitDealerModalOpen(false)}
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={<LoadingSpinner variant="page" label="Loading dashboard..." />}
    >
      <DashboardContent />
    </Suspense>
  );
}
