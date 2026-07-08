export type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type StreamChatOptions = {
  system: string;
  messages: ChatMessage[];
  temperature?: number;
  maxOutputTokens?: number;
};

/**
 * Provider abstraction — implement this interface to add a new LLM vendor.
 * Both implementations MUST return 768-dimension embeddings (the DB column
 * is vector(768)).
 */
export interface AIProvider {
  readonly name: string;
  /** Embed up to EMBED_BATCH_SIZE texts per call. */
  embed(texts: string[]): Promise<number[][]>;
  /** Stream a chat completion as text deltas. */
  streamChat(options: StreamChatOptions): AsyncGenerator<string, void, unknown>;
}

export const EMBEDDING_DIMENSION = 768;
export const EMBED_BATCH_SIZE = 50;
