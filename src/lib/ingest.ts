import type { SupabaseClient } from '@supabase/supabase-js';
import { getAIProvider, EMBED_BATCH_SIZE, EMBEDDING_DIMENSION } from '@/lib/ai';
import { chunkText } from '@/lib/chunk';

export interface IngestSource {
  /** Real URL for crawled pages, "text://<slug>" for uploaded text. */
  url: string;
  title: string;
  text: string;
}

/**
 * Shared pipeline for /api/crawl and /api/ingest:
 * upsert the page row → chunk → embed → replace that page's vectors.
 *
 * Every embedding row is tagged with BOTH chatbot_id and organization_id so
 * isolation is verifiable at the row level, not just via joins.
 *
 * `admin` is the service-role client — callers MUST have already verified
 * that the authenticated user owns `chatbotId`.
 */
export async function ingestSource(
  admin: SupabaseClient,
  params: {
    chatbotId: string;
    organizationId: string;
    source: IngestSource;
  }
): Promise<{ pageId: string; chunkCount: number }> {
  const { chatbotId, organizationId, source } = params;
  const provider = getAIProvider();

  // 1. Upsert the page row in "processing" state (re-crawl friendly).
  const { data: page, error: pageError } = await admin
    .from('chatbot_pages')
    .upsert(
      {
        chatbot_id: chatbotId,
        organization_id: organizationId,
        url: source.url,
        title: source.title,
        status: 'processing',
        error: null,
        chunk_count: 0,
      },
      { onConflict: 'chatbot_id,url' }
    )
    .select('id')
    .single();

  if (pageError || !page) {
    throw new Error(`Failed to record page: ${pageError?.message ?? 'unknown error'}`);
  }

  try {
    // 2. Chunk (~1000 chars, 200 overlap).
    const chunks = chunkText(source.text, 1000, 200);
    if (chunks.length === 0) {
      throw new Error('No usable text content found on this page');
    }

    // 3. Embed in batches.
    const vectors: number[][] = [];
    for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
      const batch = chunks.slice(i, i + EMBED_BATCH_SIZE);
      const embedded = await provider.embed(batch);
      for (const vector of embedded) {
        if (vector.length !== EMBEDDING_DIMENSION) {
          throw new Error(
            `Provider returned a ${vector.length}-dim vector; expected ${EMBEDDING_DIMENSION}`
          );
        }
      }
      vectors.push(...embedded);
    }

    // 4. Replace this page's old vectors atomically-enough for our purposes:
    //    delete then insert, scoped by page AND chatbot.
    await admin
      .from('embeddings')
      .delete()
      .eq('chatbot_id', chatbotId)
      .eq('page_id', page.id);

    const rows = chunks.map((content, i) => ({
      chatbot_id: chatbotId,
      organization_id: organizationId,
      page_id: page.id,
      content,
      embedding: vectors[i],
      metadata: { url: source.url, title: source.title, chunk_index: i },
    }));

    // Insert in batches to stay under request payload limits.
    for (let i = 0; i < rows.length; i += 100) {
      const { error: insertError } = await admin
        .from('embeddings')
        .insert(rows.slice(i, i + 100));
      if (insertError) throw new Error(`Failed to store embeddings: ${insertError.message}`);
    }

    // 5. Mark the page completed.
    await admin
      .from('chatbot_pages')
      .update({ status: 'completed', chunk_count: chunks.length, error: null })
      .eq('id', page.id);

    return { pageId: page.id, chunkCount: chunks.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown ingestion error';
    await admin
      .from('chatbot_pages')
      .update({ status: 'failed', error: message.slice(0, 500) })
      .eq('id', page.id);
    throw err;
  }
}
