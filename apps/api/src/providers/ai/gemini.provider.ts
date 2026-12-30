import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
  type Schema,
} from "@google/genai";
import { env } from "../../config/env.js";
import { AppError } from "../../middlewares/error-handler.js";
import type {
  AIChatWithToolsOptions,
  AIChatWithToolsResult,
  AIEmbeddingResult,
  AIEmbeddingTaskType,
  AIGenerateTextOptions,
  AIGenerateTextResult,
  AIProvider,
  AIToolDeclaration,
  AIToolParameterSchema,
  AIUsageMetadata,
} from "./ai-provider.interface.js";

export const EMBEDDING_VECTOR_DIMENSIONS = 768;
const DEFAULT_CHAT_TIMEOUT_MS = 35_000;
const DEFAULT_EMBEDDING_TIMEOUT_MS = 15_000;

function mapSchemaType(type: AIToolParameterSchema["type"]): Type {
  switch (type) {
    case "OBJECT":
      return Type.OBJECT;
    case "STRING":
      return Type.STRING;
    case "NUMBER":
      return Type.NUMBER;
    case "INTEGER":
      return Type.INTEGER;
    case "BOOLEAN":
      return Type.BOOLEAN;
    case "ARRAY":
      return Type.ARRAY;
  }
}

function toGenAiSchema(schema: AIToolParameterSchema): Schema {
  const result: Schema = {
    type: mapSchemaType(schema.type),
  };

  if (schema.description) {
    result.description = schema.description;
  }
  if (schema.enum) {
    result.enum = schema.enum;
  }
  if (schema.items) {
    result.items = toGenAiSchema(schema.items);
  }
  if (schema.properties) {
    const mappedProps: Record<string, Schema> = {};
    for (const [key, value] of Object.entries(schema.properties)) {
      mappedProps[key] = toGenAiSchema(value);
    }
    result.properties = mappedProps;
  }
  if (schema.required && schema.required.length > 0) {
    result.required = schema.required;
  }

  return result;
}

function toFunctionDeclarations(
  tools: AIToolDeclaration[],
): FunctionDeclaration[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: toGenAiSchema(tool.parameters),
  }));
}

function normalizeL2(vector: number[]): number[] {
  let sumSq = 0;
  for (const val of vector) {
    sumSq += val * val;
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm === 0) {
    return vector;
  }
  return vector.map((val) => val / norm);
}

function isUpstreamRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const maybeStatus = (error as { status?: number; code?: number }).status ??
    (error as { code?: number }).code;
  if (maybeStatus === 429) {
    return true;
  }
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    message.includes("429") ||
    message.includes("resource_exhausted") ||
    message.includes("quota") ||
    message.includes("rate limit")
  );
}

function mapGeminiError(error: unknown, context: string): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const message = error instanceof Error ? error.message : String(error);

  if (message.includes("AI_REQUEST_TIMEOUT")) {
    return new AppError(
      "MotorBay Assistant took too long to respond. Please try again in a moment.",
      504,
      "AI_REQUEST_TIMEOUT",
    );
  }

  if (isUpstreamRateLimitError(error)) {
    return new AppError(
      "MotorBay Assistant is temporarily busy due to provider quota limits. Please wait a minute and try again.",
      503,
      "AI_UPSTREAM_RATE_LIMITED",
    );
  }

  if (env.NODE_ENV !== "test") {
    console.error(`[gemini-provider] ${context} failed:`, message);
  }

  return new AppError(
    "MotorBay Assistant is temporarily unavailable. Please try again shortly.",
    503,
    "AI_PROVIDER_UNAVAILABLE",
  );
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timer: NodeJS.Timeout | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error("AI_REQUEST_TIMEOUT"));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export class GeminiAiProvider implements AIProvider {
  public readonly name = "gemini";
  private readonly client: GoogleGenAI;
  private readonly chatModel: string;
  private readonly embeddingModel: string;

  constructor(options?: {
    apiKey?: string;
    chatModel?: string;
    embeddingModel?: string;
  }) {
    const apiKey = options?.apiKey ?? env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new AppError(
        "GEMINI_API_KEY is not configured",
        503,
        "AI_PROVIDER_UNAVAILABLE",
      );
    }
    this.client = new GoogleGenAI({ apiKey });
    this.chatModel = options?.chatModel ?? env.GEMINI_CHAT_MODEL;
    this.embeddingModel = options?.embeddingModel ?? env.GEMINI_EMBEDDING_MODEL;
  }

  public async isAvailable(): Promise<boolean> {
    return Boolean(env.GEMINI_API_KEY);
  }

  public async generateText(
    options: AIGenerateTextOptions,
  ): Promise<AIGenerateTextResult> {
    try {
      const response = await withTimeout(
        this.client.models.generateContent({
          model: this.chatModel,
          contents: options.prompt,
          config: {
            ...(options.systemInstruction
              ? { systemInstruction: options.systemInstruction }
              : {}),
            temperature: options.temperature ?? 0.35,
            maxOutputTokens: options.maxTokens ?? env.AI_MAX_OUTPUT_TOKENS,
          },
        }),
        DEFAULT_CHAT_TIMEOUT_MS,
      );

      const promptTokens = response.usageMetadata?.promptTokenCount ?? 0;
      const completionTokens =
        response.usageMetadata?.candidatesTokenCount ?? 0;
      const totalTokens =
        response.usageMetadata?.totalTokenCount ??
        promptTokens + completionTokens;

      return {
        text: (response.text ?? "").trim(),
        model: this.chatModel,
        usage: {
          promptTokens,
          completionTokens,
          totalTokens,
        },
      };
    } catch (error) {
      throw mapGeminiError(error, "generateText");
    }
  }

  public async generateEmbedding(
    input: string,
    taskType: AIEmbeddingTaskType = "RETRIEVAL_DOCUMENT",
  ): Promise<AIEmbeddingResult> {
    const trimmed = input.trim();
    if (!trimmed) {
      throw new AppError("Cannot embed empty input", 400, "INVALID_EMBEDDING_INPUT");
    }

    try {
      const response = await withTimeout(
        this.client.models.embedContent({
          model: this.embeddingModel,
          contents: trimmed,
          config: {
            outputDimensionality: EMBEDDING_VECTOR_DIMENSIONS,
            taskType,
          },
        }),
        DEFAULT_EMBEDDING_TIMEOUT_MS,
      );

      const values = response.embeddings?.[0]?.values;
      if (!values || values.length !== EMBEDDING_VECTOR_DIMENSIONS) {
        throw new AppError(
          `Expected ${EMBEDDING_VECTOR_DIMENSIONS}-dim embedding, received ${values?.length ?? 0}`,
          503,
          "AI_EMBEDDING_DIMENSION_MISMATCH",
        );
      }

      return {
        embedding: normalizeL2(values),
        model: this.embeddingModel,
      };
    } catch (error) {
      throw mapGeminiError(error, "generateEmbedding");
    }
  }

  public async generateChatWithTools(
    options: AIChatWithToolsOptions,
  ): Promise<AIChatWithToolsResult> {
    const maxRounds = options.maxToolRounds ?? env.AI_MAX_TOOL_ROUNDS;
    const timeoutMs = options.timeoutMs ?? DEFAULT_CHAT_TIMEOUT_MS;
    const functionDeclarations = toFunctionDeclarations(options.tools);

    const rawTurns: Array<{ role: "user" | "model"; text: string }> = [
      ...options.history.map((item) => ({
        role: (item.role === "assistant" ? "model" : "user") as
          | "user"
          | "model",
        text: item.text.trim(),
      })),
      {
        role: "user" as const,
        text: options.message.trim(),
      },
    ].filter((turn) => turn.text.length > 0);

    // Drop any leading "model" turns (Gemini requires conversation to start with "user")
    while (rawTurns.length > 0 && rawTurns[0]!.role === "model") {
      rawTurns.shift();
    }

    // Merge consecutive turns with the same role so roles strictly alternate
    const normalizedTurns: Array<{ role: "user" | "model"; text: string }> = [];
    for (const turn of rawTurns) {
      const prev = normalizedTurns[normalizedTurns.length - 1];
      if (prev && prev.role === turn.role) {
        prev.text = `${prev.text}\n\n${turn.text}`;
      } else {
        normalizedTurns.push({ ...turn });
      }
    }

    const contents: Content[] = normalizedTurns.map<Content>((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    }));

    const usage: AIUsageMetadata = {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    };

    let toolCallsExecuted = 0;

    try {
      for (let round = 0; round <= maxRounds; round += 1) {
        const allowToolsThisRound =
          functionDeclarations.length > 0 && round < maxRounds;

        const response = await withTimeout(
          this.client.models.generateContent({
            model: this.chatModel,
            contents,
            config: {
              systemInstruction: options.systemInstruction,
              temperature: options.temperature ?? 0.3,
              maxOutputTokens:
                options.maxOutputTokens ?? env.AI_MAX_OUTPUT_TOKENS,
              ...(allowToolsThisRound
                ? { tools: [{ functionDeclarations }] }
                : {}),
            },
          }),
          timeoutMs,
        );

        const promptTokens = response.usageMetadata?.promptTokenCount ?? 0;
        const completionTokens =
          response.usageMetadata?.candidatesTokenCount ?? 0;
        const totalTokens =
          response.usageMetadata?.totalTokenCount ??
          promptTokens + completionTokens;

        usage.promptTokens += promptTokens;
        usage.completionTokens += completionTokens;
        usage.totalTokens += totalTokens;

        const candidateContent = response.candidates?.[0]?.content;
        const calls = response.functionCalls ?? [];

        if (!allowToolsThisRound || calls.length === 0) {
          const text = (response.text ?? "").trim();
          return {
            text,
            model: this.chatModel,
            toolCallsExecuted,
            usage,
          };
        }

        // Append model's tool-call turn verbatim (preserving thought signatures if any)
        if (candidateContent) {
          contents.push(candidateContent);
        } else {
          contents.push({
            role: "model",
            parts: calls.map<Part>((fc) => ({
              functionCall: {
                ...(fc.id ? { id: fc.id } : {}),
                name: fc.name ?? "unknown",
                args: (fc.args ?? {}) as Record<string, unknown>,
              },
            })),
          });
        }

        // Execute requested read-only tools
        const responseParts: Part[] = [];
        for (const fc of calls) {
          const toolName = fc.name ?? "";
          const toolArgs = (fc.args ?? {}) as Record<string, unknown>;
          toolCallsExecuted += 1;

          let toolResult: Record<string, unknown>;
          try {
            toolResult = await options.executeTool({
              ...(fc.id ? { id: fc.id } : {}),
              name: toolName,
              args: toolArgs,
            });
          } catch (toolError) {
            toolResult = {
              error:
                toolError instanceof Error
                  ? toolError.message
                  : "Tool execution failed",
            };
          }

          responseParts.push({
            functionResponse: {
              ...(fc.id ? { id: fc.id } : {}),
              name: toolName,
              response: toolResult,
            },
          });
        }

        contents.push({
          role: "user",
          parts: responseParts,
        });
      }

      return {
        text: "",
        model: this.chatModel,
        toolCallsExecuted,
        usage,
      };
    } catch (error) {
      throw mapGeminiError(error, "generateChatWithTools");
    }
  }
}
