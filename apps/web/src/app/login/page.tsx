"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FIELD_LIMITS, loginSchema } from "@repo/shared";
import {
  ClipboardCheck,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  AuthSplitLayout,
  type AuthPromoHighlight,
} from "@/components/auth-split-layout";
import { LoadingSpinner } from "@/components/loading-spinner";
import { MotorBayMark } from "@/components/motorbay-mark";
import { ApiClientError } from "@/lib/api";
import { notify } from "@/lib/toast";
import { useAuth, useI18n } from "@/providers/auth-provider";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const { dict, fmt } = useI18n();

  const loginHighlights: AuthPromoHighlight[] = [
    {
      icon: <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />,
      accent: "emerald",
      title: dict.auth.login.h1Title,
      description: dict.auth.login.h1Desc,
    },
    {
      icon: <ClipboardCheck className="h-4.5 w-4.5" aria-hidden="true" />,
      accent: "blue",
      title: dict.auth.login.h2Title,
      description: dict.auth.login.h2Desc,
    },
    {
      icon: <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />,
      accent: "amber",
      title: dict.auth.login.h3Title,
      description: dict.auth.login.h3Desc,
    },
  ];

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".");
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(parsed.data);
      notify.success(fmt(dict.auth.login.welcomeToast, { name: user.fullName }));
      const nextPath = searchParams.get("next");
      router.push(
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : "/dashboard",
      );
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
        notify.error(dict.auth.login.errorFallback);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitLayout
      layout="login"
      badgeLabel={dict.auth.login.badgeLabel}
      eyebrow={dict.auth.login.eyebrow}
      headline={dict.auth.login.headline}
      description={dict.auth.login.description}
      highlights={loginHighlights}
      videoSrc="/media/auth-login-cockpit.mp4"
      posterSrc="/media/auth-login-poster.jpg"
      videoLabel="Illuminated sports car dashboard gauges accelerating"
      footerPrompt={dict.auth.login.footerPrompt}
      footerLinkLabel={dict.auth.login.footerLinkLabel}
      footerLinkHref="/"
    >
      <div className="mb-auth-enter w-full rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-[0_14px_40px_-18px_rgba(15,23,42,0.14)] sm:p-8 dark:border-[#334155] dark:bg-[#1E293B] dark:shadow-[0_18px_44px_-18px_rgba(2,6,23,0.65)]">
        <div className="mb-6 flex items-center gap-3.5">
          <MotorBayMark className="h-10 w-10 shrink-0" />
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-white">
              {dict.auth.login.cardTitle}
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {dict.auth.login.cardSubtitle}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="mb-1.5 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
            >
              {dict.auth.login.emailLabel}
            </label>
            <div className="relative">
              <Mail
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
              />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                maxLength={FIELD_LIMITS.email.max}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={dict.auth.login.emailPlaceholder}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pr-3.5 pl-10 text-sm text-[#0F172A] placeholder-[#94A3B8] transition focus:border-[#2563EB] focus:bg-[#FFFFFF] focus:ring-4 focus:ring-[#2563EB]/10 focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white dark:focus:bg-[#0B1120]"
              />
            </div>
            {fieldErrors.email && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]"
            >
              {dict.auth.login.passwordLabel}
            </label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
              />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                maxLength={FIELD_LIMITS.password.max}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={dict.auth.login.passwordPlaceholder}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pr-11 pl-10 text-sm text-[#0F172A] placeholder-[#94A3B8] transition focus:border-[#2563EB] focus:bg-[#FFFFFF] focus:ring-4 focus:ring-[#2563EB]/10 focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white dark:focus:bg-[#0B1120]"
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

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && (
              <LoadingSpinner
                size="xs"
                tone="inverse"
                srLabel={dict.auth.login.submitting}
              />
            )}
            {submitting ? dict.auth.login.submitting : dict.auth.login.submit}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
          {dict.auth.login.noAccount}{" "}
          <Link
            href={
              searchParams.get("next")
                ? `/register?next=${encodeURIComponent(searchParams.get("next")!)}`
                : "/register"
            }
            className="font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
          >
            {dict.auth.login.createAccount}
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <LoadingSpinner variant="page" label="Loading sign-in form..." />
      }
    >
      <LoginForm />
    </Suspense>
  );
}
