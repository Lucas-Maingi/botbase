import { parseSSEStream } from './sse';
import { EMBEDDING_DIMENSION, type AIProvider, type StreamChatOptions } from './types';

const BASE_URL = 'https://api.openai.com/v1';
const EMBED_MODEL = 'text-embedding-3-small';

function headers(): Record<string, string> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('OPENAI_API_KEY is not set');
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${key}`,
  };
}

function chatModel(): string {
  return process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini';
}

export const openaiProvider: AIProvider = {
  name: 'openai',

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];

    const res = await fetch(`${BASE_URL}/embeddings`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        model: EMBED_MODEL,
        input: texts.map((t) => t.slice(0, 9000)),
        // Matryoshka truncation to match the vector(768) column — keeps the
        // provider swappable with Gemini without a re-migration.
        dimensions: EMBEDDING_DIMENSION,
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`OpenAI embedding failed (${res.status}): ${body.slice(0, 300)}`);
    }

    const data = (await res.json()) as { data?: { index: number; embedding: number[] }[] };
    if (!data.data || data.data.length !== texts.length) {
      throw new Error('OpenAI embedding response is malformed');
    }
    return [...data.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
  },

  async *streamChat(options: StreamChatOptions) {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        model: chatModel(),
        stream: true,
        temperature: options.temperature ?? 0.4,
        max_tokens: options.maxOutputTokens ?? 1024,
        messages: [
          { role: 'system', content: options.system },
          ...options.messages.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`OpenAI chat failed (${res.status}): ${body.slice(0, 300)}`);
    }

    for await (const payload of parseSSEStream(res)) {
      if (payload === '[DONE]') return;
      try {
        const chunk = JSON.parse(payload) as {
          choices?: { delta?: { content?: string } }[];
        };
        const text = chunk.choices?.[0]?.delta?.content ?? '';
        if (text) yield text;
      } catch {
        // Skip malformed fragments.
      }
    }
  },
};
