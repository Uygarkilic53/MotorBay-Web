import { v2 as cloudinary } from "cloudinary";
import { AppError } from "../middlewares/error-handler.js";
import { env } from "./env.js";

export const CLOUDINARY_ROOT_FOLDER = "motorbay";

export interface CloudinaryCredentials {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

const PLACEHOLDER_PATTERN = /<[^>]+>/;

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseCloudinaryUrl(rawUrl: string): CloudinaryCredentials {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      "CLOUDINARY_URL is not a valid URL. Expected format: cloudinary://<api_key>:<api_secret>@<cloud_name>.",
    );
  }

  if (parsed.protocol.toLowerCase() !== "cloudinary:") {
    throw new Error(
      "CLOUDINARY_URL must start with cloudinary:// (expected cloudinary://<api_key>:<api_secret>@<cloud_name>).",
    );
  }

  const cloudName = safeDecodeURIComponent(parsed.hostname.trim());
  const apiKey = safeDecodeURIComponent(parsed.username.trim());
  const apiSecret = safeDecodeURIComponent(parsed.password.trim());

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "CLOUDINARY_URL is missing api_key, api_secret, or cloud_name. Expected format: cloudinary://<api_key>:<api_secret>@<cloud_name>.",
    );
  }

  if (
    PLACEHOLDER_PATTERN.test(cloudName) ||
    PLACEHOLDER_PATTERN.test(apiKey) ||
    PLACEHOLDER_PATTERN.test(apiSecret)
  ) {
    throw new Error(
      "CLOUDINARY_URL contains placeholder values. Replace <api_key>, <api_secret>, and <cloud_name> with real Cloudinary credentials.",
    );
  }

  if (apiKey === apiSecret) {
    throw new Error(
      "CLOUDINARY_URL has the same value for api_key and api_secret. Replace the second value with your real Cloudinary API Secret (cloudinary://<api_key>:<api_secret>@<cloud_name>).",
    );
  }

  return { cloudName, apiKey, apiSecret };
}

export function resolveCloudinaryFolder(subfolder = ""): string {
  const cleaned = subfolder
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");

  if (!cleaned) {
    return CLOUDINARY_ROOT_FOLDER;
  }

  const segments = cleaned.split("/").filter(Boolean);
  if (segments.some((segment) => segment === "." || segment === "..")) {
    throw new AppError(
      "Invalid Cloudinary folder path",
      400,
      "INVALID_CLOUDINARY_FOLDER",
    );
  }

  const normalized =
    segments[0]?.toLowerCase() === CLOUDINARY_ROOT_FOLDER
      ? segments.slice(1)
      : segments;

  return normalized.length > 0
    ? `${CLOUDINARY_ROOT_FOLDER}/${normalized.join("/")}`
    : CLOUDINARY_ROOT_FOLDER;
}

let cloudinaryConfigured = false;
let cloudinaryConfigError: string | null = null;

if (env.CLOUDINARY_URL) {
  try {
    const credentials = parseCloudinaryUrl(env.CLOUDINARY_URL);
    process.env.CLOUDINARY_URL = env.CLOUDINARY_URL;
    cloudinary.config({
      cloud_name: credentials.cloudName,
      api_key: credentials.apiKey,
      api_secret: credentials.apiSecret,
      secure: true,
    });
    cloudinaryConfigured = true;
  } catch (error) {
    cloudinaryConfigError =
      error instanceof Error
        ? error.message
        : "CLOUDINARY_URL is invalid. Expected cloudinary://<api_key>:<api_secret>@<cloud_name>.";
    console.warn(`[Cloudinary] ${cloudinaryConfigError}`);
  }
}

export function isCloudinaryConfigured(): boolean {
  return cloudinaryConfigured;
}

export function getCloudinaryConfigError(): string | null {
  return cloudinaryConfigError;
}

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
}

async function uploadImageBufferToFolder(
  buffer: Buffer,
  subfolder: string,
  transformation: Array<Record<string, unknown>>,
): Promise<CloudinaryUploadResult> {
  if (cloudinaryConfigError) {
    throw new AppError(
      cloudinaryConfigError,
      503,
      "CLOUDINARY_MISCONFIGURED",
    );
  }

  if (!cloudinaryConfigured) {
    throw new AppError(
      "Cloudinary is not configured. Set CLOUDINARY_URL in .env.",
      503,
      "CLOUDINARY_NOT_CONFIGURED",
    );
  }

  if (!buffer || buffer.length === 0) {
    throw new AppError(
      "Cannot upload an empty image file",
      400,
      "EMPTY_IMAGE_FILE",
    );
  }

  const folder = resolveCloudinaryFolder(subfolder);

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        transformation,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          const rawMessage = error?.message;
          const isSignatureError =
            typeof rawMessage === "string" &&
            rawMessage.toLowerCase().includes("invalid signature");
          const message = isSignatureError
            ? `Image upload failed: ${rawMessage}. Verify that CLOUDINARY_URL uses the exact api_secret for your Cloudinary account (cloudinary://<api_key>:<api_secret>@<cloud_name>).`
            : rawMessage
              ? `Image upload failed: ${rawMessage}`
              : "Image upload to Cloudinary failed";

          reject(new AppError(message, 502, "CLOUDINARY_UPLOAD_FAILED"));
          return;
        }

        resolve({
          secureUrl: result.secure_url,
          publicId: result.public_id,
        });
      },
    );

    uploadStream.end(buffer);
  });
}

export async function uploadListingImageBuffer(
  buffer: Buffer,
): Promise<CloudinaryUploadResult> {
  return uploadImageBufferToFolder(buffer, "listings", [
    { width: 1920, crop: "limit" },
    { quality: "auto:good", fetch_format: "webp" },
  ]);
}

export async function uploadDealerLogoBuffer(
  buffer: Buffer,
): Promise<CloudinaryUploadResult> {
  return uploadImageBufferToFolder(buffer, "dealers", [
    { width: 512, height: 512, crop: "limit" },
    { quality: "auto:good", fetch_format: "webp" },
  ]);
}

export async function destroyCloudinaryImage(
  publicId: string | null | undefined,
): Promise<void> {
  if (!cloudinaryConfigured || !publicId) {
    return;
  }

  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
  } catch {
    // Best-effort cleanup: ignore already-deleted, invalid, or seed URLs
  }
}
