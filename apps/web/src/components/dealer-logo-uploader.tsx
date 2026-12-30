"use client";

import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { Building2, ImagePlus, Trash2, UploadCloud } from "lucide-react";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const MAX_LOGO_BYTES = 5 * 1024 * 1024;

interface DealerLogoUploaderProps {
  label?: string;
  currentLogoUrl?: string | null;
  selectedFile: File | null;
  removed?: boolean;
  disabled?: boolean;
  onSelectFile: (file: File) => void;
  onRemove: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DealerLogoUploader({
  label,
  currentLogoUrl = null,
  selectedFile,
  removed = false,
  disabled = false,
  onSelectFile,
  onRemove,
}: DealerLogoUploaderProps) {
  const { dict } = useI18n();
  const resolvedLabel = label ?? dict.dealerships.logoOptional;
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const displayedSrc =
    previewUrl ?? (!removed && currentLogoUrl ? currentLogoUrl : null);

  function validateAndAccept(file: File | undefined) {
    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      notify.error(dict.dealerships.logoInvalidType);
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      notify.error(dict.dealerships.logoTooLarge);
      return;
    }
    onSelectFile(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    validateAndAccept(event.dataTransfer.files?.[0]);
  }

  return (
    <div>
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
      >
        {resolvedLabel}
      </label>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col gap-3 rounded-xl border border-dashed p-3.5 transition sm:flex-row sm:items-center ${
          dragging
            ? "border-[#2563EB] bg-[#EFF6FF] dark:border-[#60A5FA] dark:bg-[#1E3A8A]/20"
            : "border-[#CBD5E1] bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1120]"
        } ${disabled ? "opacity-60" : ""}`}
      >
        {/* Square logo preview */}
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#1E293B]">
          {displayedSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={displayedSrc}
              alt="Showroom logo preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <Building2 className="h-7 w-7 text-[#94A3B8]" />
          )}
        </div>

        {/* Upload info & controls */}
        <div className="min-w-0 flex-1 space-y-1">
          {selectedFile ? (
            <p className="truncate text-xs font-semibold text-[#0F172A] dark:text-white">
              {selectedFile.name}{" "}
              <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">
                ({formatFileSize(selectedFile.size)})
              </span>
            </p>
          ) : displayedSrc ? (
            <p className="text-xs font-semibold text-[#0F172A] dark:text-white">
              Current showroom logo
            </p>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-white">
              <UploadCloud className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
              Drop an image here or browse
            </p>
          )}
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {dict.dealerships.logoHint}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={disabled}
            onChange={(e) => {
              validateAndAccept(e.target.files?.[0]);
              e.target.value = "";
            }}
            className="sr-only"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F1F5F9] disabled:opacity-60 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:hover:bg-[#334155]"
          >
            <ImagePlus className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
            {displayedSrc
              ? dict.dealerships.changeLogo
              : dict.dealerships.uploadLogo}
          </button>

          {displayedSrc && (
            <button
              type="button"
              disabled={disabled}
              onClick={onRemove}
              aria-label={dict.dealerships.removeLogo}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {dict.dealerships.removeLogo}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
