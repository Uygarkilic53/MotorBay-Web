"use client";

import Link from "next/link";
import {
  Building2,
  CarFront,
  Compass,
  KeyRound,
  LayoutDashboard,
  LogIn,
  PlusCircle,
  ShieldBan,
  UserPlus,
  UserX,
  Wrench,
} from "lucide-react";
import {
  ServiceStatusRetry,
  StatusBackButton,
  StatusQuickSearch,
} from "@/components/status-actions";
import { StatusPage } from "@/components/status-page";
import { useI18n } from "@/providers/auth-provider";

const PRIMARY_BTN =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-[0.99] dark:focus-visible:ring-offset-[#1E293B]";

const SECONDARY_BTN =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-[0.99] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:hover:bg-[#334155]/60 dark:focus-visible:ring-offset-[#1E293B]";

export function NotFoundView() {
  const { dict } = useI18n();
  return (
    <StatusPage
      code="404"
      tone="blue"
      badge={dict.status.notFound.badge}
      title={dict.status.notFound.title}
      description={dict.status.notFound.description}
      icon={<Compass className="h-6 w-6" />}
      primaryAction={
        <Link href="/" className={PRIMARY_BTN}>
          <CarFront className="h-4 w-4" />
          {dict.status.browseCarsLabel}
        </Link>
      }
      secondaryAction={<StatusBackButton />}
      quickLinks={[
        {
          href: "/",
          label: dict.status.browseCarsLabel,
          description: dict.status.browseCarsDesc,
          icon: <CarFront className="h-4 w-4" />,
        },
        {
          href: "/dealerships",
          label: dict.status.dealershipsLabel,
          description: dict.status.dealershipsDesc,
          icon: <Building2 className="h-4 w-4" />,
        },
        {
          href: "/listings/new",
          label: dict.status.sellCarLabel,
          description: dict.status.sellCarDesc,
          icon: <PlusCircle className="h-4 w-4" />,
        },
        {
          href: "/dashboard",
          label: dict.status.dashboardLabel,
          description: dict.status.dashboardDesc,
          icon: <LayoutDashboard className="h-4 w-4" />,
        },
      ]}
    >
      <StatusQuickSearch />
    </StatusPage>
  );
}

export function ListingNotFoundView() {
  const { dict } = useI18n();
  return (
    <StatusPage
      code="404"
      tone="blue"
      badge={dict.status.listingNotFound.badge}
      title={dict.status.listingNotFound.title}
      description={dict.status.listingNotFound.description}
      icon={<CarFront className="h-6 w-6" />}
      primaryAction={
        <Link href="/" className={PRIMARY_BTN}>
          <CarFront className="h-4 w-4" />
          {dict.status.browseCarsLabel}
        </Link>
      }
      secondaryAction={
        <Link href="/dealerships" className={SECONDARY_BTN}>
          <Building2 className="h-4 w-4" />
          {dict.status.dealershipsLabel}
        </Link>
      }
      quickLinks={[
        {
          href: "/",
          label: dict.status.browseCarsLabel,
          description: dict.status.browseCarsDesc,
          icon: <CarFront className="h-4 w-4" />,
        },
        {
          href: "/dealerships",
          label: dict.status.dealershipsLabel,
          description: dict.status.dealershipsDesc,
          icon: <Building2 className="h-4 w-4" />,
        },
        {
          href: "/listings/new",
          label: dict.status.sellCarLabel,
          description: dict.status.sellCarDesc,
          icon: <PlusCircle className="h-4 w-4" />,
        },
      ]}
    >
      <StatusQuickSearch />
    </StatusPage>
  );
}

export function ListingSellerSuspendedView() {
  const { dict } = useI18n();
  return (
    <StatusPage
      code="410"
      tone="amber"
      badge={dict.status.listingSellerSuspended.badge}
      title={dict.status.listingSellerSuspended.title}
      description={dict.status.listingSellerSuspended.description}
      icon={<UserX className="h-6 w-6" />}
      primaryAction={
        <Link href="/" className={PRIMARY_BTN}>
          <CarFront className="h-4 w-4" />
          {dict.status.browseCarsLabel}
        </Link>
      }
      secondaryAction={
        <Link href="/dealerships" className={SECONDARY_BTN}>
          <Building2 className="h-4 w-4" />
          {dict.status.dealershipsLabel}
        </Link>
      }
      quickLinks={[
        {
          href: "/",
          label: dict.status.browseCarsLabel,
          description: dict.status.browseCarsDesc,
          icon: <CarFront className="h-4 w-4" />,
        },
        {
          href: "/dealerships",
          label: dict.status.dealershipsLabel,
          description: dict.status.dealershipsDesc,
          icon: <Building2 className="h-4 w-4" />,
        },
        {
          href: "/listings/new",
          label: dict.status.sellCarLabel,
          description: dict.status.sellCarDesc,
          icon: <PlusCircle className="h-4 w-4" />,
        },
      ]}
    >
      <StatusQuickSearch />
    </StatusPage>
  );
}

export function ForbiddenView() {
  const { dict } = useI18n();
  return (
    <StatusPage
      code="403"
      tone="rose"
      badge={dict.status.forbidden.badge}
      title={dict.status.forbidden.title}
      description={dict.status.forbidden.description}
      icon={<ShieldBan className="h-6 w-6" />}
      primaryAction={
        <Link href="/dashboard" className={PRIMARY_BTN}>
          <LayoutDashboard className="h-4 w-4" />
          {dict.status.dashboardLabel}
        </Link>
      }
      secondaryAction={
        <Link href="/" className={SECONDARY_BTN}>
          <CarFront className="h-4 w-4" />
          {dict.status.browseCarsLabel}
        </Link>
      }
      quickLinks={[
        {
          href: "/dashboard",
          label: dict.status.dashboardLabel,
          description: dict.status.dashboardDesc,
          icon: <LayoutDashboard className="h-4 w-4" />,
        },
        {
          href: "/",
          label: dict.status.browseCarsLabel,
          description: dict.status.browseCarsDesc,
          icon: <CarFront className="h-4 w-4" />,
        },
        {
          href: "/login",
          label: dict.nav.signIn,
          description: dict.status.unauthorized.description,
          icon: <LogIn className="h-4 w-4" />,
        },
      ]}
    />
  );
}

export function UnauthorizedView() {
  const { dict } = useI18n();
  return (
    <StatusPage
      code="401"
      tone="amber"
      badge={dict.status.unauthorized.badge}
      title={dict.status.unauthorized.title}
      description={dict.status.unauthorized.description}
      icon={<KeyRound className="h-6 w-6" />}
      primaryAction={
        <Link href="/login" className={PRIMARY_BTN}>
          <LogIn className="h-4 w-4" />
          {dict.nav.signIn}
        </Link>
      }
      secondaryAction={
        <Link href="/register" className={SECONDARY_BTN}>
          <UserPlus className="h-4 w-4" />
          {dict.auth.login.createAccount}
        </Link>
      }
      quickLinks={[
        {
          href: "/",
          label: dict.status.browseCarsLabel,
          description: dict.status.browseCarsDesc,
          icon: <CarFront className="h-4 w-4" />,
        },
        {
          href: "/dealerships",
          label: dict.status.dealershipsLabel,
          description: dict.status.dealershipsDesc,
          icon: <Building2 className="h-4 w-4" />,
        },
        {
          href: "/login",
          label: dict.nav.signIn,
          description: dict.status.unauthorized.description,
          icon: <LogIn className="h-4 w-4" />,
        },
      ]}
    />
  );
}

export function MaintenanceView() {
  const { dict } = useI18n();
  return (
    <StatusPage
      code="503"
      tone="amber"
      badge={dict.status.maintenance.badge}
      title={dict.status.maintenance.title}
      description={dict.status.maintenance.description}
      icon={<Wrench className="h-6 w-6" />}
      primaryAction={
        <Link href="/" className={PRIMARY_BTN}>
          <CarFront className="h-4 w-4" />
          {dict.status.backHome}
        </Link>
      }
      secondaryAction={<StatusBackButton />}
      quickLinks={[
        {
          href: "/",
          label: dict.status.browseCarsLabel,
          description: dict.status.browseCarsDesc,
          icon: <CarFront className="h-4 w-4" />,
        },
        {
          href: "/dealerships",
          label: dict.status.dealershipsLabel,
          description: dict.status.dealershipsDesc,
          icon: <Building2 className="h-4 w-4" />,
        },
        {
          href: "/login",
          label: dict.nav.signIn,
          description: dict.status.unauthorized.description,
          icon: <LogIn className="h-4 w-4" />,
        },
      ]}
    >
      <ServiceStatusRetry />
    </StatusPage>
  );
}
