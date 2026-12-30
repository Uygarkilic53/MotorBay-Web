"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LanguagePreference, ThemePreference, UserRole } from "@repo/shared";
import {
  Building2,
  CarFront,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  User as UserIcon,
  X,
} from "lucide-react";
import { LoadingSpinner } from "@/components/loading-spinner";
import { NotificationBell } from "@/components/notification-bell";
import { useAuth, useI18n } from "@/providers/auth-provider";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, theme, logout, updateTheme } = useAuth();
  const { language, dict, updateLanguage } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen && !menuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setMenuOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, menuOpen]);

  const nextLanguage =
    language === LanguagePreference.EN
      ? LanguagePreference.TR
      : LanguagePreference.EN;
  const nextTheme =
    theme === ThemePreference.DARK
      ? ThemePreference.LIGHT
      : ThemePreference.DARK;

  const isVerifiedDealer =
    user?.role === UserRole.DEALER && Boolean(user.dealerProfile?.isVerified);

  const navLinks = [
    { href: "/", label: dict.nav.browseCars, icon: CarFront },
    { href: "/dealerships", label: dict.nav.dealerships, icon: Building2 },
    { href: "/listings/new", label: dict.nav.sellYourCar, icon: Plus },
  ];

  async function handleLogout() {
    setMenuOpen(false);
    setMobileOpen(false);
    await logout();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-40">
      <div className="relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 backdrop-blur-md dark:border-[#334155] dark:bg-[#0B1120]/95"
        />
        <div className="relative mx-auto flex h-16 max-w-7xl flex-nowrap items-center justify-between gap-3 px-3 sm:px-6 lg:gap-4 lg:px-6 xl:px-8">
        <div className="flex min-w-0 shrink-0 items-center gap-4 lg:gap-5 xl:gap-8">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap text-lg font-bold tracking-tight text-[#0F172A] sm:gap-2.5 dark:text-[#F8FAFC]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm sm:h-9 sm:w-9">
              <CarFront className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
            </span>
            <span className="font-display text-lg font-extrabold tracking-tight sm:text-xl">
              Motor<span className="text-[#2563EB]">Bay</span>
            </span>
          </Link>

          <nav
            aria-label={dict.nav.mainAria}
            className="hidden items-center gap-1 lg:flex"
          >
            {navLinks.map((link) => {
              const active =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition-colors xl:px-3.5 ${
                    active
                      ? "bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]"
                      : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B] dark:hover:text-white"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Desktop Right Utility Cluster (1024px+) */}
        <div className="hidden shrink-0 items-center gap-2 lg:flex xl:gap-2.5">
          <div className="flex shrink-0 items-center gap-1.5 pr-0.5">
            <button
              type="button"
              data-testid="navbar-lang-toggle"
              aria-label={`${dict.nav.switchLanguage} (${nextLanguage})`}
              onClick={() => void updateLanguage(nextLanguage)}
              className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 text-xs font-bold tracking-wide text-[#334155] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#E2E8F0] dark:hover:bg-[#334155]"
            >
              {language}
            </button>
            <button
              type="button"
              data-testid="navbar-theme-toggle"
              aria-label={
                theme === ThemePreference.DARK
                  ? dict.nav.switchToLight
                  : dict.nav.switchToDark
              }
              onClick={() => void updateTheme(nextTheme)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[#334155] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#E2E8F0] dark:hover:bg-[#334155]"
            >
              {theme === ThemePreference.DARK ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>

          {isLoading ? (
            <div className="flex h-9 w-24 shrink-0 items-center justify-center">
              <LoadingSpinner size="xs" srLabel={dict.nav.checkingSession} />
            </div>
          ) : user ? (
            <div className="flex shrink-0 items-center gap-2">
              <NotificationBell />
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5 text-sm font-medium text-[#0F172A] transition hover:border-[#CBD5E1] hover:bg-[#F8FAFC] xl:px-3 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:hover:border-[#475569]"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2563EB]/10 text-xs font-semibold text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]">
                    {user.fullName.charAt(0).toUpperCase()}
                  </span>
                  <span className="max-w-[108px] truncate xl:max-w-[144px]">
                    {user.fullName}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150 ${
                      menuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {menuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setMenuOpen(false)}
                    />
                    <div className="mb-nav-sheet-enter absolute right-0 z-20 mt-2 w-60 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-1.5 shadow-xl dark:border-[#334155] dark:bg-[#1E293B]">
                      <div className="border-b border-[#E2E8F0] px-3 py-2.5 dark:border-[#334155]">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-[#0F172A] dark:text-white">
                            {user.fullName}
                          </p>
                          <span className="shrink-0 rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-bold text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]">
                            {dict.enums.userRole[user.role]}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {user.email}
                        </p>
                      </div>
                      <Link
                        href="/dashboard"
                        onClick={() => setMenuOpen(false)}
                        className="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#334155] transition hover:bg-[#F1F5F9] dark:text-[#E2E8F0] dark:hover:bg-[#334155]/60"
                      >
                        <LayoutDashboard className="h-4 w-4 shrink-0" />
                        {dict.nav.dashboard}
                      </Link>
                      {isVerifiedDealer && (
                        <Link
                          href="/dealerships/my"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#334155] transition hover:bg-[#F1F5F9] dark:text-[#E2E8F0] dark:hover:bg-[#334155]/60"
                        >
                          <Building2 className="h-4 w-4 shrink-0" />
                          {dict.nav.dealershipSettings}
                        </Link>
                      )}
                      {user.role === UserRole.ADMIN && (
                        <Link
                          href="/admin"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#2563EB] transition hover:bg-[#EFF6FF] dark:text-[#60A5FA] dark:hover:bg-[#334155]/60"
                        >
                          <ShieldCheck className="h-4 w-4 shrink-0" />
                          {dict.nav.adminModeration}
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <LogOut className="h-4 w-4 shrink-0" />
                        {dict.nav.signOut}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] xl:px-4 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] dark:hover:bg-[#334155]"
            >
              <UserIcon className="h-4 w-4 shrink-0" />
              {dict.nav.signIn}
            </Link>
          )}

          <Link
            href="/listings/new"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2563EB] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-[0.99] xl:px-4"
          >
            <Plus className="h-4 w-4 shrink-0" />
            {dict.nav.postListing}
          </Link>
        </div>

        {/* Compact / Split-Screen / Mobile Right Cluster (< 1024px) */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 lg:hidden">
          <Link
            href="/listings/new"
            className="hidden items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8] active:scale-[0.99] sm:inline-flex"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            {dict.nav.postListing}
          </Link>

          <button
            type="button"
            data-testid="navbar-lang-toggle-mobile"
            aria-label={`${dict.nav.switchLanguage} (${nextLanguage})`}
            onClick={() => void updateLanguage(nextLanguage)}
            className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-2 text-xs font-bold text-[#334155] transition hover:bg-[#F8FAFC] sm:px-2.5 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#E2E8F0] dark:hover:bg-[#334155]"
          >
            {language}
          </button>

          <button
            type="button"
            data-testid="navbar-theme-toggle-mobile"
            aria-label={
              theme === ThemePreference.DARK
                ? dict.nav.switchToLight
                : dict.nav.switchToDark
            }
            onClick={() => void updateTheme(nextTheme)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[#334155] transition hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#E2E8F0] dark:hover:bg-[#334155]"
          >
            {theme === ThemePreference.DARK ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {user && <NotificationBell />}

          <button
            type="button"
            data-testid="navbar-mobile-toggle"
            aria-label={mobileOpen ? dict.nav.closeMenu : dict.nav.openMenu}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition sm:h-10 sm:w-10 ${
              mobileOpen
                ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] dark:border-[#60A5FA] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]"
                : "border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:hover:bg-[#334155]"
            }`}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
        </div>
      </div>

      {/* Floating Responsive Navigation Sheet (< 1024px) */}
      {mobileOpen && (
        <>
          <div
            aria-hidden="true"
            className="mb-backdrop-enter fixed inset-0 top-16 z-30 bg-slate-950/40 backdrop-blur-[2px] lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
          <div
            data-testid="navbar-mobile-sheet"
            className="absolute inset-x-0 top-full z-40 px-3 pt-2.5 pb-4 sm:px-6 lg:hidden"
          >
            <div className="mb-nav-sheet-enter mx-auto max-w-2xl overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-3.5 shadow-2xl ring-1 ring-slate-900/5 dark:border-[#334155] dark:bg-[#0F172A] dark:ring-white/10">
              {user && (
                <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0]/80 bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#334155] dark:bg-[#1E293B]/80">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-sm font-bold text-white shadow-xs">
                      {user.fullName.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#0F172A] dark:text-white">
                        {user.fullName}
                      </p>
                      <p className="truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {user.email}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]">
                    {dict.enums.userRole[user.role]}
                  </span>
                </div>
              )}

              <div>
                <p className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-[#64748B]">
                  {dict.nav.exploreSection}
                </p>
                <nav
                  aria-label={dict.nav.mainAria}
                  className="grid grid-cols-1 gap-1.5 sm:grid-cols-3"
                >
                  {navLinks.map((link) => {
                    const Icon = link.icon;
                    const active =
                      link.href === "/"
                        ? pathname === "/"
                        : pathname.startsWith(link.href);
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setMobileOpen(false)}
                        className={`flex min-h-[44px] items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                          active
                            ? "bg-[#2563EB] text-white shadow-xs"
                            : "border border-transparent text-[#0F172A] hover:bg-[#F1F5F9] sm:border-[#E2E8F0]/70 sm:bg-[#F8FAFC]/60 dark:text-[#F8FAFC] dark:hover:bg-[#1E293B] sm:dark:border-[#334155]/70 sm:dark:bg-[#1E293B]/40"
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active
                              ? "text-white"
                              : "text-[#2563EB] dark:text-[#60A5FA]"
                          }`}
                        />
                        <span className="truncate">{link.label}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>

              <div className="my-3 border-t border-[#E2E8F0] dark:border-[#334155]" />

              <div>
                <p className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-[#64748B]">
                  {dict.nav.accountSection}
                </p>

                {user ? (
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    <Link
                      href="/dashboard"
                      onClick={() => setMobileOpen(false)}
                      className={`flex min-h-[44px] items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                        pathname.startsWith("/dashboard")
                          ? "bg-[#EFF6FF] font-semibold text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]"
                          : "text-[#334155] hover:bg-[#F1F5F9] dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                      }`}
                    >
                      <LayoutDashboard className="h-4 w-4 shrink-0 text-[#64748B] dark:text-[#94A3B8]" />
                      <span>{dict.nav.dashboard}</span>
                    </Link>

                    {isVerifiedDealer && (
                      <Link
                        href="/dealerships/my"
                        onClick={() => setMobileOpen(false)}
                        className={`flex min-h-[44px] items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                          pathname.startsWith("/dealerships/my")
                            ? "bg-[#EFF6FF] font-semibold text-[#2563EB] dark:bg-[#1E293B] dark:text-[#60A5FA]"
                            : "text-[#334155] hover:bg-[#F1F5F9] dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                        }`}
                      >
                        <Building2 className="h-4 w-4 shrink-0 text-[#64748B] dark:text-[#94A3B8]" />
                        <span>{dict.nav.dealershipSettings}</span>
                      </Link>
                    )}

                    {user.role === UserRole.ADMIN && (
                      <Link
                        href="/admin"
                        onClick={() => setMobileOpen(false)}
                        className={`flex min-h-[44px] items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                          pathname.startsWith("/admin")
                            ? "bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#2563EB]/25 dark:bg-[#2563EB]/20 dark:text-[#93C5FD]"
                            : "bg-[#EFF6FF]/60 text-[#2563EB] hover:bg-[#EFF6FF] dark:bg-[#1E293B] dark:text-[#60A5FA] dark:hover:bg-[#334155]/70"
                        }`}
                      >
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>{dict.nav.adminPanel}</span>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex min-h-[44px] items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <LogOut className="h-4 w-4 shrink-0" />
                      <span>{dict.nav.signOut}</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:hover:bg-[#334155]"
                    >
                      <UserIcon className="h-4 w-4 shrink-0" />
                      {dict.nav.signIn}
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8]"
                    >
                      {dict.nav.register}
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
