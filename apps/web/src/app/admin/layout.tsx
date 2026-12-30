"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { UserRole } from "@repo/shared";
import {
  ArrowLeft,
  Building2,
  CarFront,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  Layers3,
  LayoutDashboard,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import {
  AdminOverviewProvider,
  useAdminOverview,
} from "@/components/admin/admin-context";
import { LoadingSpinner } from "@/components/loading-spinner";
import { useAuth, useI18n } from "@/providers/auth-provider";

const SIDEBAR_STORAGE_KEY = "motorbay_admin_sidebar_collapsed";

function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { dict, fmt } = useI18n();
  const { overview } = useAdminOverview();

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1") {
        setSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileDrawerOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileDrawerOpen]);

  function toggleDesktopSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  const pendingListings = overview?.pendingListings ?? 0;
  const pendingDealers = overview?.pendingDealers ?? 0;
  const totalPending = pendingListings + pendingDealers;

  const navItems = [
    {
      href: "/admin",
      label: dict.admin.nav.overview,
      icon: LayoutDashboard,
      exact: true,
      badge: 0,
    },
    {
      href: "/admin/listings",
      label: dict.admin.nav.listings,
      icon: CarFront,
      exact: false,
      badge: pendingListings,
    },
    {
      href: "/admin/dealers",
      label: dict.admin.nav.dealers,
      icon: Building2,
      exact: false,
      badge: pendingDealers,
    },
    {
      href: "/admin/catalog",
      label: dict.admin.nav.catalog,
      icon: Layers3,
      exact: false,
      badge: 0,
    },
    {
      href: "/admin/users",
      label: dict.admin.nav.users,
      icon: Users,
      exact: false,
      badge: 0,
    },
    {
      href: "/admin/payments",
      label: dict.admin.nav.payments,
      icon: CreditCard,
      exact: false,
      badge: 0,
    },
  ];

  const activeItem =
    navItems.find((item) =>
      item.exact ? pathname === item.href : pathname.startsWith(item.href),
    ) ?? navItems[0]!;
  const ActiveIcon = activeItem.icon;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F8FAFC] dark:bg-[#0B1120]">
      {/* Compact Contextual Admin Command Bar (< 1024px) */}
      <div className="sticky top-16 z-30 border-b border-[#E2E8F0] bg-[#F8FAFC]/95 backdrop-blur-md lg:hidden dark:border-[#334155] dark:bg-[#0B1120]/95">
        <div className="flex h-13 w-full items-center justify-between gap-2 px-3 sm:px-6">
          <button
            type="button"
            data-testid="admin-nav-toggle"
            aria-label={
              mobileDrawerOpen ? dict.admin.closeNav : dict.admin.openNav
            }
            aria-expanded={mobileDrawerOpen}
            aria-controls="admin-mobile-drawer"
            onClick={() => setMobileDrawerOpen((prev) => !prev)}
            className="group inline-flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] py-1.5 pr-2.5 pl-1.5 text-left shadow-xs transition hover:border-[#2563EB]/50 hover:bg-[#EFF6FF]/40 active:scale-[0.99] dark:border-[#334155] dark:bg-[#1E293B] dark:hover:border-[#60A5FA]/50"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-xs transition group-hover:bg-[#1D4ED8]">
              <PanelLeft className="h-4 w-4" />
            </span>

            <span className="hidden text-xs font-semibold whitespace-nowrap text-[#64748B] sm:inline dark:text-[#94A3B8]">
              {dict.admin.consoleTitle}
            </span>
            <ChevronRight
              aria-hidden="true"
              className="hidden h-3.5 w-3.5 shrink-0 text-[#94A3B8] sm:inline"
            />

            <span className="inline-flex min-w-0 items-center gap-1.5">
              <ActiveIcon className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
              <span className="truncate text-xs font-bold whitespace-nowrap text-[#0F172A] sm:text-sm dark:text-white">
                {activeItem.label}
              </span>
            </span>

            {activeItem.badge > 0 ? (
              <span className="inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-950">
                {activeItem.badge}
              </span>
            ) : totalPending > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F59E0B]/15 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FBBF24]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                {totalPending}
              </span>
            ) : null}

            <ChevronDown
              aria-hidden="true"
              className={`ml-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform duration-150 ${
                mobileDrawerOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          <Link
            href="/"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#475569] shadow-xs transition hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:hover:bg-[#334155] dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{dict.admin.backToSite}</span>
            <span className="sm:hidden">{dict.listingDetail.home}</span>
          </Link>
        </div>
      </div>

      {/* Slide-Over Admin Navigation Drawer (< 1024px) */}
      {mobileDrawerOpen && (
        <div
          id="admin-mobile-drawer"
          data-testid="admin-mobile-drawer"
          role="dialog"
          aria-modal="true"
          aria-label={dict.admin.consoleTitle}
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            aria-hidden="true"
            className="mb-backdrop-enter fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileDrawerOpen(false)}
          />

          <aside className="mb-drawer-left-enter relative z-10 flex h-full w-72 max-w-[86vw] flex-col border-r border-[#E2E8F0] bg-[#FFFFFF] shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-4 dark:border-[#334155]">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                    {dict.admin.consoleTitle}
                  </p>
                  <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {user?.fullName}
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="admin-nav-close"
                aria-label={dict.admin.closeNav}
                onClick={() => setMobileDrawerOpen(false)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B] dark:hover:text-white"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {totalPending > 0 && (
              <div className="mx-3 mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#F59E0B]/30 bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-[#B45309] dark:border-[#F59E0B]/25 dark:bg-[#F59E0B]/10 dark:text-[#FBBF24]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {fmt(dict.admin.pendingQueueBadge, { count: totalPending })}
                  </span>
                </span>
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#F59E0B]" />
              </div>
            )}

            <nav
              aria-label="Admin navigation"
              className="flex-1 space-y-1 overflow-y-auto px-3 py-3"
            >
              <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-[#64748B]">
                {dict.admin.sectionsLabel}
              </p>

              {navItems.map((item) => {
                const Icon = item.icon;
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={`flex min-h-[44px] items-center justify-between gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      active
                        ? "bg-[#2563EB] text-white shadow-sm shadow-blue-600/20"
                        : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B] dark:hover:text-white"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge > 0 && (
                      <span
                        className={`inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                          active
                            ? "bg-[#FBBF24] text-slate-950"
                            : "bg-[#F59E0B] text-slate-950"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-[#E2E8F0] p-3 dark:border-[#334155]">
              <Link
                href="/"
                onClick={() => setMobileDrawerOpen(false)}
                className="flex min-h-[42px] w-full items-center gap-2 whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:hover:bg-[#334155] dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                <span>{dict.admin.backToSite}</span>
              </Link>
            </div>
          </aside>
        </div>
      )}

      <div className="flex w-full">
        {/* Dedicated Collapsible Desktop Admin Left Sidebar (1024px+) */}
        <aside
          data-testid="admin-desktop-sidebar"
          data-collapsed={sidebarCollapsed ? "true" : "false"}
          className={`hidden lg:sticky lg:top-16 lg:z-20 lg:flex lg:h-[calc(100vh-4rem)] lg:shrink-0 lg:flex-col lg:border-r lg:border-[#E2E8F0] lg:bg-[#FFFFFF] lg:transition-[width] lg:duration-200 lg:ease-out dark:lg:border-[#334155] dark:lg:bg-[#1E293B] ${
            sidebarCollapsed ? "lg:w-[76px]" : "lg:w-64"
          }`}
        >
          <div
            className={`flex items-center border-b border-[#E2E8F0] py-3.5 dark:border-[#334155] ${
              sidebarCollapsed
                ? "justify-center px-3"
                : "justify-between gap-2 px-4"
            }`}
          >
            {!sidebarCollapsed && (
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                    {dict.admin.consoleTitle}
                  </p>
                  <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {user?.fullName}
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              data-testid="admin-sidebar-collapse-toggle"
              aria-label={
                sidebarCollapsed
                  ? dict.admin.expandSidebar
                  : dict.admin.collapseSidebar
              }
              title={
                sidebarCollapsed
                  ? dict.admin.expandSidebar
                  : dict.admin.collapseSidebar
              }
              onClick={toggleDesktopSidebar}
              className={`inline-flex shrink-0 items-center justify-center rounded-xl border transition ${
                sidebarCollapsed
                  ? "h-10 w-10 border-[#E2E8F0] bg-[#F8FAFC] text-[#2563EB] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#60A5FA] dark:hover:bg-[#334155]"
                  : "h-8 w-8 border-transparent text-[#64748B] hover:border-[#E2E8F0] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:border-[#334155] dark:hover:bg-[#0F172A] dark:hover:text-white"
              }`}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4.5 w-4.5" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          {!sidebarCollapsed && totalPending > 0 && (
            <div className="mx-3 mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#F59E0B]/30 bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-[#B45309] dark:border-[#F59E0B]/25 dark:bg-[#F59E0B]/10 dark:text-[#FBBF24]">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {fmt(dict.admin.pendingQueueBadge, { count: totalPending })}
                </span>
              </span>
              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#F59E0B]" />
            </div>
          )}

          <nav
            aria-label="Admin navigation"
            className={`flex-1 space-y-1 py-3 ${
              sidebarCollapsed
                ? "overflow-visible px-2.5"
                : "overflow-y-auto px-3"
            }`}
          >
            {!sidebarCollapsed && (
              <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-[#64748B]">
                {dict.admin.sectionsLabel}
              </p>
            )}

            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);

              if (sidebarCollapsed) {
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-label={
                      item.badge > 0
                        ? `${item.label} (${item.badge})`
                        : item.label
                    }
                    className={`group relative mx-auto flex h-11 w-11 items-center justify-center rounded-xl transition ${
                      active
                        ? "bg-[#2563EB] text-white shadow-sm shadow-blue-600/20"
                        : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:bg-[#334155]/60 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5 shrink-0" />
                    {item.badge > 0 && (
                      <span className="absolute -top-1 -right-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#F59E0B] px-1 py-0.5 text-[10px] font-bold leading-none tabular-nums text-slate-950 shadow-xs">
                        {item.badge}
                      </span>
                    )}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-full z-40 ml-3 hidden items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F172A] px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg group-hover:inline-flex group-focus-visible:inline-flex dark:border dark:border-[#475569] dark:bg-[#0F172A]"
                    >
                      <span>{item.label}</span>
                      {item.badge > 0 && (
                        <span className="rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-950">
                          {item.badge}
                        </span>
                      )}
                    </span>
                  </Link>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "bg-[#2563EB] text-white shadow-sm shadow-blue-600/20"
                      : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:bg-[#334155]/60 dark:hover:text-white"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge > 0 && (
                    <span
                      className={`inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                        active
                          ? "bg-[#FBBF24] text-slate-950"
                          : "bg-[#F59E0B] text-slate-950"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-[#E2E8F0] p-3 dark:border-[#334155]">
            {sidebarCollapsed ? (
              <Link
                href="/"
                aria-label={dict.admin.backToSite}
                className="group relative mx-auto flex h-10 w-10 items-center justify-center rounded-xl text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:bg-[#334155]/60 dark:hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-full z-40 ml-3 hidden whitespace-nowrap rounded-lg bg-[#0F172A] px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg group-hover:inline-flex group-focus-visible:inline-flex dark:border dark:border-[#475569] dark:bg-[#0F172A]"
                >
                  {dict.admin.backToSite}
                </span>
              </Link>
            ) : (
              <Link
                href="/"
                className="flex w-full items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:bg-[#334155]/60 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                <span>{dict.admin.backToSite}</span>
              </Link>
            )}
          </div>
        </aside>

        {/* Main Admin Workspace */}
        <div className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </div>
      </div>
    </div>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading } = useAuth();
  const { dict } = useI18n();

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      const next = encodeURIComponent(pathname || "/admin");
      router.replace(`/login?next=${next}`);
      return;
    }
    if (user.role !== UserRole.ADMIN) {
      router.replace("/");
    }
  }, [isLoading, user, pathname, router]);

  if (isLoading) {
    return (
      <LoadingSpinner
        variant="page"
        size="lg"
        label={dict.admin.guard.checking}
      />
    );
  }

  if (!user || user.role !== UserRole.ADMIN) {
    return (
      <LoadingSpinner
        variant="page"
        size="lg"
        label="Redirecting..."
      />
    );
  }

  return (
    <AdminOverviewProvider>
      <AdminShell>{children}</AdminShell>
    </AdminOverviewProvider>
  );
}
