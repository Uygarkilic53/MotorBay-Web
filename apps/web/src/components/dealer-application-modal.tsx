"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  FIELD_LIMITS,
  resubmitDealerApplicationSchema,
  SubscriptionStatus,
  TAX_NUMBER_MAX_LENGTH,
  TAX_NUMBER_MIN_LENGTH,
  upgradeToDealerSchema,
  UserRole,
  type SubscriptionSummaryDto,
} from "@repo/shared";
import { AlertTriangle, Info, X } from "lucide-react";
import { DealerLogoUploader } from "@/components/dealer-logo-uploader";
import { LoadingSpinner } from "@/components/loading-spinner";
import { ApiClientError, dealersApi, paymentsApi } from "@/lib/api";
import { sanitizeTaxNumber } from "@/lib/input-sanitizers";
import { notify } from "@/lib/toast";
import { useAuth, useI18n } from "@/providers/auth-provider";

const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white";

interface DealerApplicationModalProps {
  open: boolean;
  mode: "apply" | "resubmit";
  onClose: () => void;
}

export function DealerApplicationModal({
  open,
  mode,
  onClose,
}: DealerApplicationModalProps) {
  const { user, setUserState } = useAuth();
  const { dict, fmt } = useI18n();

  const [subSummary, setSubSummary] = useState<SubscriptionSummaryDto | null>(
    null,
  );
  const [companyName, setCompanyName] = useState("");
  const [taxNumber, setTaxNumber] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");
  const [existingLogoUrl, setExistingLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (mode === "resubmit" && user?.dealerProfile) {
      setCompanyName(user.dealerProfile.companyName);
      setTaxNumber(user.dealerProfile.taxNumber);
      setCity(user.dealerProfile.city);
      setDistrict(user.dealerProfile.district);
      setAddress(user.dealerProfile.address);
      setExistingLogoUrl(user.dealerProfile.logoUrl);
      setLogoFile(null);
      setLogoRemoved(false);
    } else {
      setCompanyName("");
      setTaxNumber("");
      setCity("");
      setDistrict("");
      setAddress("");
      setExistingLogoUrl(null);
      setLogoFile(null);
      setLogoRemoved(false);
    }
  }, [open, mode, user]);

  useEffect(() => {
    if (!open || mode !== "apply" || !user || user.role !== UserRole.INDIVIDUAL) {
      setSubSummary(null);
      return;
    }
    let active = true;
    paymentsApi
      .subscription()
      .then((res) => {
        if (active) setSubSummary(res.subscription);
      })
      .catch(() => {
        if (active) setSubSummary(null);
      });
    return () => {
      active = false;
    };
  }, [open, mode, user]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open || !user) return null;

  const isResubmit = mode === "resubmit";
  const rejectionReason = user.dealerProfile?.rejectionReason ?? null;
  const hasActiveIndividualPro = Boolean(
    subSummary?.status === SubscriptionStatus.ACTIVE &&
      (!subSummary.endsAt || new Date(subSummary.endsAt).getTime() > Date.now()),
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const schema = isResubmit
      ? resubmitDealerApplicationSchema
      : upgradeToDealerSchema;

    const parsed = schema.safeParse({
      companyName,
      taxNumber,
      city,
      district,
      address,
      logoUrl: null,
    });

    if (!parsed.success) {
      notify.error(
        parsed.error.issues[0]?.message ??
          "Please complete all required fields.",
      );
      return;
    }

    setSubmitting(true);
    try {
      let resolvedLogoUrl: string | null = logoRemoved
        ? null
        : existingLogoUrl;
      if (logoFile) {
        const uploaded = await dealersApi.uploadLogo(logoFile);
        resolvedLogoUrl = uploaded.logoUrl;
      }

      if (isResubmit) {
        const res = await dealersApi.resubmitApplication({
          ...parsed.data,
          logoUrl: resolvedLogoUrl,
        });
        setUserState(res.user);
        notify.success(
          fmt(dict.dealerships.resubmitSuccess, {
            company: res.dealerProfile.companyName,
          }),
        );
      } else {
        const res = await dealersApi.upgrade({
          ...parsed.data,
          logoUrl: resolvedLogoUrl,
        });
        setUserState(res.user);
        notify.success(
          fmt(dict.dealerships.applySuccess, {
            company: res.dealerProfile.companyName,
          }),
        );
      }

      onClose();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : isResubmit
            ? dict.dealerships.resubmitFailed
            : dict.dealerships.upgradeFailed,
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        isResubmit
          ? dict.dealerships.resubmitTitle
          : dict.dealerships.upgradeTitle
      }
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
        onClick={() => {
          if (!submitting) onClose();
        }}
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-6 py-4 dark:border-[#334155]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
              {isResubmit ? "Application Revision" : "Dealership Application"}
            </p>
            <h2 className="mt-0.5 font-display text-xl font-bold text-[#0F172A] dark:text-white">
              {isResubmit
                ? dict.dealerships.resubmitTitle
                : dict.dealerships.upgradeTitle}
            </h2>
            <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
              {isResubmit
                ? dict.dealerships.resubmitSubtitle
                : dict.dealerships.applyInfoNote}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close application modal"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#334155]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {isResubmit && rejectionReason && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div className="space-y-1">
                <p className="font-bold uppercase tracking-wider">
                  {dict.notifications.reasonLabel}
                </p>
                <p className="whitespace-pre-line text-sm">{rejectionReason}</p>
              </div>
            </div>
          )}

          {!isResubmit && hasActiveIndividualPro && (
            <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/35 dark:text-blue-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
              <p>
                Your active <strong>Individual Pro</strong> plan will stay active
                while your application is pending review. If an admin approves
                your dealership, it will be cancelled automatically with a{" "}
                <strong>prorated refund</strong>.
              </p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  {dict.dealerships.companyName} *
                </label>
                <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {companyName.length}/{FIELD_LIMITS.companyName.max}
                </span>
              </div>
              <input
                type="text"
                required
                minLength={FIELD_LIMITS.companyName.min}
                maxLength={FIELD_LIMITS.companyName.max}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Bosphorus Oto A.Ş."
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  {dict.dealerships.taxNumber} *
                </label>
                <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {taxNumber.length}/{TAX_NUMBER_MAX_LENGTH}
                </span>
              </div>
              <input
                type="text"
                required
                minLength={TAX_NUMBER_MIN_LENGTH}
                maxLength={TAX_NUMBER_MAX_LENGTH}
                pattern="[A-Za-z0-9]{5,20}"
                title="5 to 20 letters and numbers (e.g. DE292929291 or 1234567890)"
                autoCapitalize="characters"
                value={taxNumber}
                onChange={(e) =>
                  setTaxNumber(sanitizeTaxNumber(e.target.value))
                }
                placeholder="e.g. DE292929291 or 1234567890"
                className={INPUT_CLASS}
              />
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Letters and numbers only (5–20 characters)
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  {dict.dealerships.city} *
                </label>
                <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {city.length}/{FIELD_LIMITS.city.max}
                </span>
              </div>
              <input
                type="text"
                required
                minLength={FIELD_LIMITS.city.min}
                maxLength={FIELD_LIMITS.city.max}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="İstanbul"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  {dict.dealerships.district} *
                </label>
                <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {district.length}/{FIELD_LIMITS.district.max}
                </span>
              </div>
              <input
                type="text"
                required
                minLength={FIELD_LIMITS.district.min}
                maxLength={FIELD_LIMITS.district.max}
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="Beşiktaş"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {dict.dealerships.address} *
              </label>
              <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {address.length}/{FIELD_LIMITS.address.max}
              </span>
            </div>
            <input
              type="text"
              required
              minLength={FIELD_LIMITS.address.min}
              maxLength={FIELD_LIMITS.address.max}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, building, and showroom suite"
              className={INPUT_CLASS}
            />
          </div>

          <DealerLogoUploader
            label={dict.dealerships.logoOptional}
            currentLogoUrl={existingLogoUrl}
            selectedFile={logoFile}
            removed={logoRemoved}
            disabled={submitting}
            onSelectFile={(file) => {
              setLogoFile(file);
              setLogoRemoved(false);
            }}
            onRemove={() => {
              setLogoFile(null);
              setLogoRemoved(true);
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4 dark:border-[#334155] dark:bg-[#0B1120]">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {submitting && (
              <LoadingSpinner
                size="xs"
                tone="inverse"
                srLabel="Submitting application"
              />
            )}
            {submitting
              ? isResubmit
                ? dict.dealerships.resubmitting
                : dict.dealerships.upgrading
              : isResubmit
                ? dict.dealerships.resubmitSubmit
                : dict.dealerships.upgradeSubmit}
          </button>
        </div>
      </form>
    </div>
  );
}
