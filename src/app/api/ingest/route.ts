import { NextResponse } from 'next/server';
import { requireChatbotOwnership } from '@/lib/auth';
import { ingestSource } from '@/lib/ingest';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const MAX_TEXT_LENGTH = 200_000; // ~200 KB of pasted text / uploaded document

interface IngestBody {
  chatbotId?: unknown;
  title?: unknown;
  text?: unknown;
}

/** Upload raw text (pasted docs, FAQs, policies) as training material. */
export async function POST(request: Request) {
  let body: IngestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { chatbotId, title, text } = body;
  if (!isUuid(chatbotId)) {
    return NextResponse.json({ error: 'chatbotId must be a UUID' }, { status: 400 });
  }
  if (typeof title !== 'string' || title.trim().length === 0 || title.length > 120) {
    return NextResponse.json({ error: 'title is required (max 120 chars)' }, { status: 400 });
  }
  if (typeof text !== 'string' || text.trim().length < 50) {
    return NextResponse.json(
      { error: 'text is required (at least 50 characters)' },
      { status: 400 }
    );
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return NextResponse.json(
      { error: `text exceeds the ${MAX_TEXT_LENGTH.toLocaleString()} character limit` },
      { status: 413 }
    );
  }

  const ownership = await requireChatbotOwnership(chatbotId);
  if (!ownership) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 60);

  try {
    const { pageId, chunkCount } = await ingestSource(createAdminClient(), {
      chatbotId: ownership.chatbotId,
      organizationId: ownership.organizationId,
      source: {
        url: `text://${slug || 'document'}-${Date.now().toString(36)}`,
        title: title.trim(),
        text,
      },
    });
    return NextResponse.json({ ok: true, pageId, chunkCount });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ingestion failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
