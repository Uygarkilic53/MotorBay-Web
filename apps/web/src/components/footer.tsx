"use client";

import Link from "next/link";
import { CarFront } from "lucide-react";
import { useI18n } from "@/providers/auth-provider";

export function Footer() {
  const { dict, fmt } = useI18n();
  const currentYear = new Date().getFullYear();

  const footerLinks = [
    { href: "/", label: dict.footer.browseCars },
    { href: "/dealerships", label: dict.footer.dealerships },
    { href: "/listings/new", label: dict.footer.sellYourCar },
    { href: "/dashboard", label: dict.footer.dashboard },
  ];

  return (
    <footer className="mt-16 border-t border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#0B1120]">
      <div className="mx-auto max-w-7xl px-4 pt-9 sm:px-6 lg:px-8 lg:pt-10">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-xs">
              <CarFront className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#0F172A] dark:text-white">
                Motor<span className="text-[#2563EB]">Bay</span>
              </p>
              <p className="truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                {dict.footer.tagline}
              </p>
            </div>
          </div>

          <nav
            aria-label={dict.footer.navAria}
            className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-xs font-medium text-[#64748B] sm:flex-nowrap sm:gap-x-7 sm:text-sm lg:shrink-0 dark:text-[#94A3B8]"
          >
            {footerLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="whitespace-nowrap transition-colors hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-7 border-t border-[#E2E8F0]/80 pt-5 pb-20 sm:pb-16 lg:pb-7 dark:border-[#334155]/70">
          <p
            suppressHydrationWarning
            className="text-xs text-[#94A3B8] dark:text-[#64748B]"
          >
            {fmt(dict.footer.copyright, { year: currentYear })}
          </p>
        </div>
      </div>
    </footer>
  );
}
