import { geminiProvider } from './gemini';
import { openaiProvider } from './openai';
import type { AIProvider } from './types';

export type { AIProvider, ChatMessage, StreamChatOptions } from './types';
export { EMBEDDING_DIMENSION, EMBED_BATCH_SIZE } from './types';

/**
 * Provider registry. Switch vendors by setting AI_PROVIDER=gemini|openai —
 * no code changes required. Both providers emit vector(768) embeddings.
 */
export function getAIProvider(): AIProvider {
  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  switch (provider) {
    case 'openai':
      return openaiProvider;
    case 'gemini':
      return geminiProvider;
    default:
      throw new Error(`Unknown AI_PROVIDER "${provider}" (expected "gemini" or "openai")`);
  }
}
