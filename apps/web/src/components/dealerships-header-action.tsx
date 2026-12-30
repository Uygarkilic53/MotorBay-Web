"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { DealerVerificationStatus, UserRole } from "@repo/shared";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Clock,
  ShieldCheck,
  X,
} from "lucide-react";
import { DealerApplicationModal } from "@/components/dealer-application-modal";
import { useAuth, useI18n } from "@/providers/auth-provider";

function DealershipsHeaderActionInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading } = useAuth();
  const { dict, fmt } = useI18n();

  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [resubmitModalOpen, setResubmitModalOpen] = useState(false);
  const [pendingInfoOpen, setPendingInfoOpen] = useState(false);

  const editAppParam = searchParams.get("editApplication");

  useEffect(() => {
    if (
      editAppParam === "1" &&
      !isLoading &&
      user?.dealerProfile?.verificationStatus ===
        DealerVerificationStatus.REJECTED
    ) {
      setResubmitModalOpen(true);
    }
  }, [editAppParam, isLoading, user]);

  function handleCloseResubmit() {
    setResubmitModalOpen(false);
    if (editAppParam === "1") {
      router.replace("/dealerships", { scroll: false });
    }
  }

  if (isLoading) {
    return (
      <div className="h-[42px] w-44 animate-pulse rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B]" />
    );
  }

  // Verified DEALER -> Go to My Dealership
  if (
    user?.role === UserRole.DEALER &&
    user.dealerProfile?.isVerified
  ) {
    return (
      <Link
        href="/dealerships/my"
        className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8]"
      >
        <Building2 className="h-4 w-4" />
        {dict.dealerships.myDealerBtn}
        <ArrowRight className="h-4 w-4" />
      </Link>
    );
  }

  // Signed-in ADMIN -> Manage Dealers in Admin Console
  if (user?.role === UserRole.ADMIN) {
    return (
      <Link
        href="/admin/dealers"
        className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:hover:bg-[#334155]"
      >
        <ShieldCheck className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
        {dict.admin.nav.dealers}
      </Link>
    );
  }

  // Guest -> Register with Dealer tab pre-selected
  if (!user) {
    return (
      <Link
        href="/register?role=DEALER"
        className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:hover:bg-[#334155]"
      >
        <Building2 className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
        {dict.dealerships.openDealerBtn}
      </Link>
    );
  }

  const profile = user.dealerProfile;

  // Individual with PENDING application
  if (
    profile &&
    profile.verificationStatus === DealerVerificationStatus.PENDING
  ) {
    return (
      <>
        <button
          type="button"
          onClick={() => setPendingInfoOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 shadow-xs transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/60"
        >
          <Clock className="h-4 w-4" />
          {dict.dealerships.applicationPendingBtn}
        </button>

        {pendingInfoOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={dict.dealerships.applicationPendingTitle}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <div
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
              onClick={() => setPendingInfoOpen(false)}
            />
            <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
                  <Clock className="h-5 w-5" />
                  <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                    {dict.dealerships.applicationPendingTitle}
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setPendingInfoOpen(false)}
                  className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#334155]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                {fmt(dict.dealerships.applicationPendingDesc, {
                  company: profile.companyName,
                })}
              </p>
              <div className="mt-4 space-y-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs dark:border-[#334155] dark:bg-[#0B1120]">
                <p>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dealerships.companyName}:
                  </span>{" "}
                  <strong className="text-[#0F172A] dark:text-white">
                    {profile.companyName}
                  </strong>
                </p>
                <p className="font-mono">
                  <span className="font-sans text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dealerships.taxNumber}:
                  </span>{" "}
                  <strong className="text-[#0F172A] dark:text-white">
                    {profile.taxNumber}
                  </strong>
                </p>
                <p>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    {dict.dealerships.city}:
                  </span>{" "}
                  <strong className="text-[#0F172A] dark:text-white">
                    {profile.city}, {profile.district}
                  </strong>
                </p>
              </div>
              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setPendingInfoOpen(false)}
                  className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // Individual with REJECTED application
  if (
    profile &&
    profile.verificationStatus === DealerVerificationStatus.REJECTED
  ) {
    return (
      <>
        <button
          type="button"
          onClick={() => setResubmitModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 shadow-xs transition hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-950/60"
        >
          <AlertTriangle className="h-4 w-4" />
          {dict.dealerships.applicationRejectedBtn}
        </button>

        <DealerApplicationModal
          open={resubmitModalOpen}
          mode="resubmit"
          onClose={handleCloseResubmit}
        />
      </>
    );
  }

  // Signed-in INDIVIDUAL with no application -> Open Application Modal
  return (
    <>
      <button
        type="button"
        onClick={() => setApplyModalOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl border border-[#2563EB]/40 bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#2563EB] shadow-xs transition hover:bg-[#EFF6FF] dark:border-[#60A5FA]/40 dark:bg-[#1E293B] dark:text-[#60A5FA] dark:hover:bg-[#334155]"
      >
        <Building2 className="h-4 w-4" />
        {dict.dealerships.openDealerBtn}
      </button>

      <DealerApplicationModal
        open={applyModalOpen}
        mode="apply"
        onClose={() => setApplyModalOpen(false)}
      />
    </>
  );
}

export function DealershipsHeaderAction() {
  return (
    <Suspense
      fallback={
        <div className="h-[42px] w-44 animate-pulse rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B]" />
      }
    >
      <DealershipsHeaderActionInner />
    </Suspense>
  );
}
