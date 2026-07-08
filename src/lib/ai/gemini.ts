import { parseSSEStream } from './sse';
import type { AIProvider, StreamChatOptions } from './types';

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const EMBED_MODEL = 'text-embedding-004'; // 768 dimensions

function apiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set');
  return key;
}

function chatModel(): string {
  return process.env.GEMINI_CHAT_MODEL || 'gemini-1.5-flash';
}

export const geminiProvider: AIProvider = {
  name: 'gemini',

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];

    const res = await fetch(
      `${BASE_URL}/models/${EMBED_MODEL}:batchEmbedContents?key=${apiKey()}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model: `models/${EMBED_MODEL}`,
            content: { parts: [{ text: text.slice(0, 9000) }] },
          })),
        }),
        signal: AbortSignal.timeout(30_000),
      }
    );

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Gemini embedding failed (${res.status}): ${body.slice(0, 300)}`);
    }

    const data = (await res.json()) as { embeddings?: { values: number[] }[] };
    if (!data.embeddings || data.embeddings.length !== texts.length) {
      throw new Error('Gemini embedding response is malformed');
    }
    return data.embeddings.map((e) => e.values);
  },

  async *streamChat(options: StreamChatOptions) {
    const res = await fetch(
      `${BASE_URL}/models/${chatModel()}:streamGenerateContent?alt=sse&key=${apiKey()}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: options.system }] },
          contents: options.messages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          })),
          generationConfig: {
            temperature: options.temperature ?? 0.4,
            maxOutputTokens: options.maxOutputTokens ?? 1024,
          },
          safetySettings: [
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
            { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
          ],
        }),
        signal: AbortSignal.timeout(60_000),
      }
    );

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Gemini chat failed (${res.status}): ${body.slice(0, 300)}`);
    }

    for await (const payload of parseSSEStream(res)) {
      try {
        const chunk = JSON.parse(payload) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text =
          chunk.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
        if (text) yield text;
      } catch {
        // Skip malformed keep-alive fragments.
      }
    }
  },
};
