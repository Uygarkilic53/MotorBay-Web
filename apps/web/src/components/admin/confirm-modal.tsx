"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { LoadingSpinner } from "@/components/loading-spinner";
import { useI18n } from "@/providers/auth-provider";

export type ConfirmModalTone = "primary" | "emerald" | "amber" | "danger";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: ConfirmModalTone;
  busy?: boolean;
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

const CONFIRM_BUTTON_CLASSES: Record<ConfirmModalTone, string> = {
  primary: "bg-[#2563EB] text-white hover:bg-[#1D4ED8] focus-visible:ring-[#2563EB]",
  emerald: "bg-[#10B981] text-white hover:bg-[#059669] focus-visible:ring-[#10B981]",
  amber: "bg-[#F59E0B] text-slate-950 hover:bg-[#D97706] focus-visible:ring-[#F59E0B]",
  danger: "bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500",
};

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "primary",
  busy = false,
  children,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const { dict } = useI18n();
  const resolvedCancelLabel = cancelLabel ?? dict.common.cancel;
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        onCancel();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, busy, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={() => {
          if (!busy) onCancel();
        }}
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]">
        <div className="flex items-start justify-between gap-3">
          <h2
            id="confirm-modal-title"
            className="font-display text-lg font-bold text-[#0F172A] dark:text-white"
          >
            {title}
          </h2>
          <button
            type="button"
            aria-label={dict.common.close}
            disabled={busy}
            onClick={onCancel}
            className="rounded-lg p-1 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 dark:text-[#94A3B8] dark:hover:bg-[#334155] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
          {description}
        </p>

        {children && <div className="mt-4">{children}</div>}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#334155] transition hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
          >
            {resolvedCancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-offset-[#1E293B] ${CONFIRM_BUTTON_CLASSES[tone]}`}
          >
            {busy && (
              <LoadingSpinner
                size="xs"
                tone={tone === "amber" ? "brand" : "inverse"}
                srLabel={dict.common.loading}
              />
            )}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

