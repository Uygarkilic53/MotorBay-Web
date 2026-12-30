import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const localEnvPath = path.resolve(currentDir, "../../.env");

dotenv.config({ path: localEnvPath });

const durationStringSchema = z
  .string()
  .trim()
  .regex(
    /^\d+[smhdw]?$/i,
    "Duration must be a positive integer optionally followed by s, m, h, d, or w (e.g. 15m, 7d)",
  );

const optionalEnvString = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().trim().min(1).optional(),
);

const envBoolean = (defaultValue: boolean) =>
  z.preprocess((value) => {
    if (value === undefined || value === null) {
      return defaultValue;
    }
    if (typeof value === "boolean") {
      return value;
    }
    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (normalized === "") return defaultValue;
      if (normalized === "true" || normalized === "1") return true;
      if (normalized === "false" || normalized === "0") return false;
    }
    return value;
  }, z.boolean());

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    CORS_ORIGIN: z.string().min(1).default("http://localhost:3000"),
    FRONTEND_URL: z.string().url().default("http://localhost:3000"),
    DATABASE_URL: z
      .string()
      .url()
      .default(
        "postgresql://motorbay:motorbay_dev_password@localhost:5432/motorbay",
      ),
    REDIS_URL: z.string().url().default("redis://localhost:6379"),
    JWT_ACCESS_SECRET: z
      .string()
      .min(16, "JWT_ACCESS_SECRET must be at least 16 characters"),
    JWT_REFRESH_SECRET: z
      .string()
      .min(16, "JWT_REFRESH_SECRET must be at least 16 characters"),
    JWT_ACCESS_EXPIRES_IN: durationStringSchema.default("15m"),
    JWT_REFRESH_EXPIRES_IN: durationStringSchema.default("7d"),
    CLOUDINARY_URL: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? undefined : value,
      z
        .string()
        .trim()
        .refine(
          (val) => val.toLowerCase().startsWith("cloudinary://"),
          "CLOUDINARY_URL must start with cloudinary://",
        )
        .optional(),
    ),
    STRIPE_SECRET_KEY: optionalEnvString,
    STRIPE_WEBHOOK_SECRET: optionalEnvString,
    STRIPE_DEALER_PRICE_ID: optionalEnvString,
    STRIPE_INDIVIDUAL_PRICE_ID: optionalEnvString,
    RATE_LIMIT_ENABLED: envBoolean(true),
    AI_PROVIDER: z
      .enum(["auto", "none", "disabled", "gemini", "ollama"])
      .default("auto"),
    GEMINI_API_KEY: optionalEnvString,
    GEMINI_CHAT_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
    GEMINI_EMBEDDING_MODEL: z
      .string()
      .trim()
      .min(1)
      .default("gemini-embedding-001"),
    AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(128).max(4096).default(1024),
    AI_MAX_TOOL_ROUNDS: z.coerce.number().int().min(1).max(6).default(4),
    AI_RATE_LIMIT_FREE_PER_MIN: z.coerce.number().int().min(1).max(60).default(4),
    AI_RATE_LIMIT_FREE_PER_DAY: z.coerce.number().int().min(1).max(1000).default(20),
    AI_RATE_LIMIT_PRO_PER_MIN: z.coerce.number().int().min(1).max(120).default(8),
    AI_RATE_LIMIT_PRO_PER_DAY: z.coerce.number().int().min(1).max(2000).default(75),
    AI_RATE_LIMIT_ADMIN_PER_MIN: z.coerce.number().int().min(1).max(200).default(15),
    AI_RATE_LIMIT_ADMIN_PER_DAY: z.coerce.number().int().min(1).max(5000).default(150),
    AI_GLOBAL_DAILY_REQUEST_LIMIT: z.coerce.number().int().min(10).max(100000).default(100),
    AI_GLOBAL_DAILY_TOKEN_LIMIT: z.coerce.number().int().min(10000).max(50000000).default(500000),
    AI_EMBEDDING_SYNC_ENABLED: envBoolean(true),
    AI_EMBEDDING_BATCH_SIZE: z.coerce.number().int().min(1).max(50).default(5),
    AI_EMBEDDING_DELAY_MS: z.coerce.number().int().min(0).max(10000).default(1200),
    OLLAMA_BASE_URL: z.string().url().default("http://localhost:11434"),
    OLLAMA_CHAT_MODEL: z.string().trim().min(1).default("llama3.1:8b"),
    OLLAMA_EMBEDDING_MODEL: z
      .string()
      .trim()
      .min(1)
      .default("nomic-embed-text"),
    CATALOG_API_PROVIDER: z
      .enum(["nhtsa", "carapi"])
      .default("carapi"),
    CARAPI_TOKEN: optionalEnvString,
    CARAPI_SECRET: optionalEnvString,
  })
  .superRefine((data, ctx) => {
    if (data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["JWT_REFRESH_SECRET"],
        message: "JWT_REFRESH_SECRET must be different from JWT_ACCESS_SECRET",
      });
    }
  });

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error(
    "Invalid environment variables:",
    parsedEnv.error.flatten().fieldErrors,
  );
  throw new Error("Environment validation failed. Check your .env file.");
}

export const env = parsedEnv.data;
export type Env = z.infer<typeof envSchema>;

export type EffectiveAiProvider = "none" | "gemini" | "ollama";

export function resolveEffectiveAiProvider(
  config: Pick<Env, "AI_PROVIDER" | "GEMINI_API_KEY"> = env,
): EffectiveAiProvider {
  if (config.AI_PROVIDER === "disabled") {
    return "none";
  }
  if (config.AI_PROVIDER === "gemini") {
    return config.GEMINI_API_KEY ? "gemini" : "none";
  }
  if (config.AI_PROVIDER === "ollama") {
    return "ollama";
  }
  // "auto" or legacy "none": activate Gemini automatically when GEMINI_API_KEY is configured
  if (config.GEMINI_API_KEY) {
    return "gemini";
  }
  return "none";
}
