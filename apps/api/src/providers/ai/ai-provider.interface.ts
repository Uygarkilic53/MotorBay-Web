export type AIEmbeddingTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export interface AIGenerateTextOptions {
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface AIUsageMetadata {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface AIGenerateTextResult {
  text: string;
  model: string;
  usage?: AIUsageMetadata;
}

export interface AIEmbeddingResult {
  embedding: number[];
  model: string;
}

export interface AIToolParameterSchema {
  type: "OBJECT" | "STRING" | "NUMBER" | "INTEGER" | "BOOLEAN" | "ARRAY";
  description?: string;
  enum?: string[];
  items?: AIToolParameterSchema;
  properties?: Record<string, AIToolParameterSchema>;
  required?: string[];
}

export interface AIToolDeclaration {
  name: string;
  description: string;
  parameters: AIToolParameterSchema;
}

export interface AIChatMessage {
  role: "user" | "assistant";
  text: string;
}

export interface AIToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface AIChatWithToolsOptions {
  message: string;
  history: AIChatMessage[];
  systemInstruction: string;
  tools: AIToolDeclaration[];
  executeTool: (call: AIToolCall) => Promise<Record<string, unknown>>;
  temperature?: number;
  maxOutputTokens?: number;
  maxToolRounds?: number;
  timeoutMs?: number;
}

export interface AIChatWithToolsResult {
  text: string;
  model: string;
  toolCallsExecuted: number;
  usage: AIUsageMetadata;
}

/**
 * Provider-agnostic AI interface so Gemini API, Ollama, or other LLM backends
 * can be swapped in without changing domain/business logic.
 */
export interface AIProvider {
  readonly name: string;
  isAvailable(): Promise<boolean>;
  generateText(options: AIGenerateTextOptions): Promise<AIGenerateTextResult>;
  generateEmbedding(
    input: string,
    taskType?: AIEmbeddingTaskType,
  ): Promise<AIEmbeddingResult>;
  generateChatWithTools(
    options: AIChatWithToolsOptions,
  ): Promise<AIChatWithToolsResult>;
}
