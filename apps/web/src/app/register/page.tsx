"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FIELD_LIMITS,
  registerSchema,
  TAX_NUMBER_MAX_LENGTH,
  TAX_NUMBER_MIN_LENGTH,
  UserRole,
} from "@repo/shared";
import {
  BadgeCheck,
  Building2,
  CarFront,
  Eye,
  EyeOff,
  LayoutDashboard,
  ShieldCheck,
  SlidersHorizontal,
  User as UserIcon,
  Zap,
} from "lucide-react";
import {
  AuthSplitLayout,
  type AuthPromoHighlight,
} from "@/components/auth-split-layout";
import { LoadingSpinner } from "@/components/loading-spinner";
import { MotorBayMark } from "@/components/motorbay-mark";
import { ApiClientError } from "@/lib/api";
import { sanitizePhone, sanitizeTaxNumber } from "@/lib/input-sanitizers";
import { notify } from "@/lib/toast";
import { useAuth, useI18n } from "@/providers/auth-provider";

type AccountType = UserRole.INDIVIDUAL | UserRole.DEALER;

const INDIVIDUAL_PROMO = {
  badgeLabel: "For Private Buyers & Sellers",
  eyebrow: "REGISTER ON MOTORBAY",
  headline: "Create your MotorBay account and buy or sell with clarity.",
  description:
    "Publish your car with a guided multi-step wizard, document panel-by-panel condition upfront, and use our AI assistant to evaluate listings before making a move.",
  highlights: [
    {
      icon: <CarFront className="h-4.5 w-4.5" aria-hidden="true" />,
      accent: "blue",
      title: "Guided Listing Wizard",
      description:
        "Select exact brand, model, trim, specs, and gallery photos in minutes.",
    },
    {
      icon: <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />,
      accent: "emerald",
      title: "Transparent Vehicle History",
      description:
        "Share 13-panel original, painted, and replaced inspection status upfront.",
    },
    {
      icon: <SlidersHorizontal className="h-4.5 w-4.5" aria-hidden="true" />,
      accent: "amber",
      title: "Personalized Dashboard & Theme",
      description:
        "Track your active vehicles and save your light or dark workspace preference.",
    },
  ] satisfies AuthPromoHighlight[],
};

const DEALER_PROMO = {
  badgeLabel: "For Verified Dealerships",
  eyebrow: "DEALERSHIP SHOWROOM",
  headline: "Register your dealership on MotorBay and reach ready buyers.",
  description:
    "Launch a verified gallery profile with your showroom location, manage fleet inventory from one console, and boost priority vehicles to the top of search.",
  highlights: [
    {
      icon: <BadgeCheck className="h-4.5 w-4.5" aria-hidden="true" />,
      accent: "emerald",
      title: "Verified Showroom Badge",
      description:
        "Build buyer trust with your approved gallery name, tax ID, and city showroom.",
    },
    {
      icon: <Zap className="h-4.5 w-4.5" aria-hidden="true" />,
      accent: "amber",
      title: "Featured Listing Boosts",
      description:
        "Highlight flagship stock in featured search results to accelerate inquiries.",
    },
    {
      icon: <LayoutDashboard className="h-4.5 w-4.5" aria-hidden="true" />,
      accent: "blue",
      title: "Centralized Fleet Console",
      description:
        "Publish, update pricing, and manage dealership details in one place.",
    },
  ] satisfies AuthPromoHighlight[],
};

const INPUT_CLASS =
  "min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder-[#94A3B8] transition focus:border-[#2563EB] focus:bg-[#FFFFFF] focus:ring-4 focus:ring-[#2563EB]/10 focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white dark:focus:bg-[#0B1120]";

const DEALER_INPUT_CLASS =
  "min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder-[#94A3B8] transition focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/10 focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white";

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { register } = useAuth();
  const { dict, fmt } = useI18n();

  const initialRole =
    searchParams.get("role")?.toUpperCase() === UserRole.DEALER
      ? UserRole.DEALER
      : UserRole.INDIVIDUAL;
  const [role, setRole] = useState<AccountType>(initialRole);

  useEffect(() => {
    if (searchParams.get("role")?.toUpperCase() === UserRole.DEALER) {
      setRole(UserRole.DEALER);
    }
  }, [searchParams]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [companyName, setCompanyName] = useState("");
  const [taxNumber, setTaxNumber] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const activePromo =
    role === UserRole.DEALER ? DEALER_PROMO : INDIVIDUAL_PROMO;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFieldErrors({});

    const payload =
      role === UserRole.DEALER
        ? {
            email,
            password,
            fullName,
            phone: phone.trim() ? phone : undefined,
            role,
            dealerProfile: {
              companyName,
              taxNumber,
              city,
              district,
              address,
            },
          }
        : {
            email,
            password,
            fullName,
            phone: phone.trim() ? phone : undefined,
            role,
          };

    const parsed = registerSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".");
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      notify.error("Please check the highlighted fields.");
      return;
    }

    setSubmitting(true);
    try {
      const user = await register(parsed.data);
      notify.success(fmt(dict.auth.register.successToast, { name: user.fullName }));
      const nextPath = searchParams.get("next");
      const safeNext =
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : "/dashboard";
      router.push(safeNext);
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.details) {
          const nextErrors: Record<string, string> = {};
          for (const detail of error.details) {
            nextErrors[detail.path] = detail.message;
          }
          setFieldErrors(nextErrors);
        }
        notify.error(error.message);
      } else {
        notify.error(dict.auth.register.errorFallback);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      layout="register"
      badgeLabel={dict.auth.register.badgeLabel}
      eyebrow={dict.auth.register.eyebrow}
      headline={dict.auth.register.headline}
      description={dict.auth.register.description}
      highlights={activePromo.highlights}
      videoSrc="/media/auth-register-bay.mp4"
      posterSrc="/media/auth-register-poster.jpg"
      videoLabel="Sleek sports car inside a modern architectural garage bay"
      footerPrompt={dict.auth.register.footerPrompt}
      footerLinkLabel={dict.auth.register.footerLinkLabel}
      footerLinkHref="/"
    >
      <div className="mb-auth-enter w-full rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-[0_14px_40px_-18px_rgba(15,23,42,0.14)] sm:p-8 dark:border-[#334155] dark:bg-[#1E293B] dark:shadow-[0_18px_44px_-18px_rgba(2,6,23,0.65)]">
        <div className="mb-6 flex items-center gap-3.5">
          <MotorBayMark className="h-10 w-10 shrink-0" />
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-white">
              {dict.auth.register.cardTitle}
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {dict.auth.register.cardSubtitle}
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Account type"
          className="mb-6 grid grid-cols-2 gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 dark:border-[#334155] dark:bg-[#0B1120]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={role === UserRole.INDIVIDUAL}
            onClick={() => setRole(UserRole.INDIVIDUAL)}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
              role === UserRole.INDIVIDUAL
                ? "bg-[#FFFFFF] text-[#2563EB] shadow-xs dark:bg-[#1E293B] dark:text-[#60A5FA]"
                : "text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white"
            }`}
          >
            <UserIcon className="h-4 w-4" aria-hidden="true" />
            {dict.enums.userRole.INDIVIDUAL}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={role === UserRole.DEALER}
            onClick={() => setRole(UserRole.DEALER)}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${
              role === UserRole.DEALER
                ? "bg-[#FFFFFF] text-[#2563EB] shadow-xs dark:bg-[#1E293B] dark:text-[#60A5FA]"
                : "text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white"
            }`}
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            {dict.enums.userRole.DEALER}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-fullname"
                className="mb-1.5 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
              >
                {dict.auth.register.fullNameLabel}
              </label>
              <input
                id="reg-fullname"
                type="text"
                minLength={FIELD_LIMITS.fullName.min}
                maxLength={FIELD_LIMITS.fullName.max}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={dict.auth.register.fullNamePlaceholder}
                className={INPUT_CLASS}
              />
              {fieldErrors.fullName && (
                <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.fullName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="mb-1.5 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
              >
                {dict.auth.register.phoneLabel}
              </label>
              <input
                id="reg-phone"
                type="tel"
                minLength={FIELD_LIMITS.phone.min}
                maxLength={FIELD_LIMITS.phone.max}
                value={phone}
                onChange={(e) => setPhone(sanitizePhone(e.target.value))}
                placeholder={dict.auth.register.phonePlaceholder}
                className={INPUT_CLASS}
              />
              {fieldErrors.phone && (
                <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.phone}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="reg-email"
              className="mb-1.5 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
            >
              {dict.auth.register.emailLabel}
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              maxLength={FIELD_LIMITS.email.max}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className={INPUT_CLASS}
            />
            {fieldErrors.email && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-password"
              className="mb-1.5 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
            >
              {dict.auth.register.passwordLabel}
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={FIELD_LIMITS.password.min}
                maxLength={FIELD_LIMITS.password.max}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={dict.auth.register.passwordPlaceholder}
                className={`${INPUT_CLASS} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? dict.auth.login.hidePassword
                    : dict.auth.login.showPassword
                }
                aria-pressed={showPassword}
                className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-[#E2E8F0]/60 hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563EB] dark:text-[#94A3B8] dark:hover:bg-[#334155]/60 dark:hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                {fieldErrors.password}
              </p>
            )}
          </div>

          {role === UserRole.DEALER && (
            <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#334155] dark:bg-[#0B1120]">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                {dict.auth.register.dealerSectionTitle}
              </p>
              <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/35 dark:text-blue-200">
                {dict.dealerships.applyInfoNote}
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-company"
                    className="mb-1.5 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    {dict.auth.register.companyNameLabel}
                  </label>
                  <input
                    id="reg-company"
                    type="text"
                    minLength={FIELD_LIMITS.companyName.min}
                    maxLength={FIELD_LIMITS.companyName.max}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder={dict.auth.register.companyNamePlaceholder}
                    className={DEALER_INPUT_CLASS}
                  />
                  {fieldErrors["dealerProfile.companyName"] && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors["dealerProfile.companyName"]}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="reg-tax"
                      className="block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      {dict.auth.register.taxNumberLabel}
                    </label>
                    <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {taxNumber.length}/{TAX_NUMBER_MAX_LENGTH}
                    </span>
                  </div>
                  <input
                    id="reg-tax"
                    type="text"
                    minLength={TAX_NUMBER_MIN_LENGTH}
                    maxLength={TAX_NUMBER_MAX_LENGTH}
                    pattern="[A-Za-z0-9]{5,20}"
                    autoCapitalize="characters"
                    value={taxNumber}
                    onChange={(e) =>
                      setTaxNumber(sanitizeTaxNumber(e.target.value))
                    }
                    placeholder={dict.auth.register.taxNumberPlaceholder}
                    className={DEALER_INPUT_CLASS}
                  />
                  {fieldErrors["dealerProfile.taxNumber"] && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors["dealerProfile.taxNumber"]}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-city"
                    className="mb-1.5 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    {dict.auth.register.cityLabel}
                  </label>
                  <input
                    id="reg-city"
                    type="text"
                    minLength={FIELD_LIMITS.city.min}
                    maxLength={FIELD_LIMITS.city.max}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={dict.auth.register.cityPlaceholder}
                    className={DEALER_INPUT_CLASS}
                  />
                  {fieldErrors["dealerProfile.city"] && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors["dealerProfile.city"]}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-district"
                    className="mb-1.5 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    {dict.auth.register.districtLabel}
                  </label>
                  <input
                    id="reg-district"
                    type="text"
                    minLength={FIELD_LIMITS.district.min}
                    maxLength={FIELD_LIMITS.district.max}
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder={dict.auth.register.districtPlaceholder}
                    className={DEALER_INPUT_CLASS}
                  />
                  {fieldErrors["dealerProfile.district"] && (
                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors["dealerProfile.district"]}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-address"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  {dict.auth.register.addressLabel}
                </label>
                <input
                  id="reg-address"
                  type="text"
                  minLength={FIELD_LIMITS.address.min}
                  maxLength={FIELD_LIMITS.address.max}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={dict.auth.register.addressPlaceholder}
                  className={DEALER_INPUT_CLASS}
                />
                {fieldErrors["dealerProfile.address"] && (
                  <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                    {fieldErrors["dealerProfile.address"]}
                  </p>
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && (
              <LoadingSpinner
                size="xs"
                tone="inverse"
                srLabel={dict.auth.register.submitting}
              />
            )}
            {submitting
              ? dict.auth.register.submitting
              : dict.auth.register.submit}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
          {dict.auth.register.haveAccount}{" "}
          <Link
            href={
              searchParams.get("next")
                ? `/login?next=${encodeURIComponent(searchParams.get("next")!)}`
                : "/login"
            }
            className="font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
          >
            {dict.auth.register.signInLink}
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={<LoadingSpinner variant="page" label="Loading registration..." />}
    >
      <RegisterFormContent />
    </Suspense>
  );
}
