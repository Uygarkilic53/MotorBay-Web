import { env, resolveEffectiveAiProvider } from "../../config/env.js";
import { AppError } from "../../middlewares/error-handler.js";
import type {
  AIChatWithToolsOptions,
  AIChatWithToolsResult,
  AIEmbeddingResult,
  AIGenerateTextOptions,
  AIGenerateTextResult,
  AIProvider,
} from "./ai-provider.interface.js";
import { GeminiAiProvider } from "./gemini.provider.js";

export type {
  AIProvider,
  AIGenerateTextOptions,
  AIGenerateTextResult,
  AIEmbeddingResult,
  AIEmbeddingTaskType,
  AIToolDeclaration,
  AIToolParameterSchema,
  AIToolCall,
  AIChatMessage,
  AIChatWithToolsOptions,
  AIChatWithToolsResult,
  AIUsageMetadata,
} from "./ai-provider.interface.js";
export {
  GeminiAiProvider,
  EMBEDDING_VECTOR_DIMENSIONS,
} from "./gemini.provider.js";

class DisabledAiProvider implements AIProvider {
  public readonly name = "none";

  public async isAvailable(): Promise<boolean> {
    return false;
  }

  public async generateText(
    _options: AIGenerateTextOptions,
  ): Promise<AIGenerateTextResult> {
    throw new AppError(
      "AI provider is not configured",
      503,
      "AI_PROVIDER_UNAVAILABLE",
    );
  }

  public async generateEmbedding(_input: string): Promise<AIEmbeddingResult> {
    throw new AppError(
      "AI provider is not configured",
      503,
      "AI_PROVIDER_UNAVAILABLE",
    );
  }

  public async generateChatWithTools(
    _options: AIChatWithToolsOptions,
  ): Promise<AIChatWithToolsResult> {
    throw new AppError(
      "AI provider is not configured",
      503,
      "AI_PROVIDER_UNAVAILABLE",
    );
  }
}

let cachedProvider: AIProvider | null = null;
let cachedProviderKey: string | null = null;

export function getAiProvider(): AIProvider {
  const effective = resolveEffectiveAiProvider(env);
  const key = `${effective}:${env.GEMINI_CHAT_MODEL}:${env.GEMINI_EMBEDDING_MODEL}:${Boolean(env.GEMINI_API_KEY)}`;

  if (cachedProvider && cachedProviderKey === key) {
    return cachedProvider;
  }

  if (effective === "gemini" && env.GEMINI_API_KEY) {
    cachedProvider = new GeminiAiProvider();
  } else {
    cachedProvider = new DisabledAiProvider();
  }

  cachedProviderKey = key;
  return cachedProvider;
}

export function setAiProviderOverride(provider: AIProvider | null): void {
  cachedProvider = provider;
  cachedProviderKey = provider ? "__override__" : null;
}
