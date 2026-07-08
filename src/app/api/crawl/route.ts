import { NextResponse } from 'next/server';
import { requireChatbotOwnership } from '@/lib/auth';
import { crawlSite, normalizeUrl } from '@/lib/crawler';
import { ingestSource } from '@/lib/ingest';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Crawl + embed can take a while; raise the serverless limit (Vercel Pro
// allows up to 300s — on Hobby this is capped lower, so keep CRAWL_MAX_PAGES
// modest there).
export const maxDuration = 300;

interface CrawlBody {
  chatbotId?: unknown;
  url?: unknown;
  maxPages?: unknown;
  maxDepth?: unknown;
}

export async function POST(request: Request) {
  let body: CrawlBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { chatbotId, url } = body;
  if (!isUuid(chatbotId)) {
    return NextResponse.json({ error: 'chatbotId must be a UUID' }, { status: 400 });
  }
  if (typeof url !== 'string' || url.length > 2000) {
    return NextResponse.json({ error: 'url is required' }, { status: 400 });
  }

  // Accept "example.com" as well as full URLs.
  const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  const startUrl = normalizeUrl(withScheme);
  if (!startUrl) {
    return NextResponse.json(
      { error: 'URL is invalid or points to a disallowed host' },
      { status: 400 }
    );
  }

  // ── Tenant gate: session must own this chatbot (RLS-backed check) ──
  const ownership = await requireChatbotOwnership(chatbotId);
  if (!ownership) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const maxPages = Math.min(
    Math.max(Number(body.maxPages) || Number(process.env.CRAWL_MAX_PAGES ?? 15), 1),
    50
  );
  const maxDepth = Math.min(
    Math.max(Number(body.maxDepth) || Number(process.env.CRAWL_MAX_DEPTH ?? 2), 0),
    3
  );

  const admin = createAdminClient();
  const results: { url: string; status: 'completed' | 'failed'; chunks: number }[] = [];

  try {
    await crawlSite(startUrl, { maxPages, maxDepth }, async (page) => {
      // Ingest page-by-page so partial progress survives a timeout.
      try {
        const { chunkCount } = await ingestSource(admin, {
          chatbotId: ownership.chatbotId,
          organizationId: ownership.organizationId,
          source: { url: page.url, title: page.title, text: page.text },
        });
        results.push({ url: page.url, status: 'completed', chunks: chunkCount });
      } catch {
        // ingestSource already marked the page row as failed.
        results.push({ url: page.url, status: 'failed', chunks: 0 });
      }
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Crawl failed';
    return NextResponse.json({ error: message, results }, { status: 500 });
  }

  if (results.length === 0) {
    return NextResponse.json(
      { error: 'No readable pages found at that URL', results },
      { status: 422 }
    );
  }

  return NextResponse.json({
    ok: true,
    pagesProcessed: results.length,
    totalChunks: results.reduce((sum, r) => sum + r.chunks, 0),
    results,
  });
}
