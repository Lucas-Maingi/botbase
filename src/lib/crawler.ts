import * as cheerio from 'cheerio';

export interface CrawledPage {
  url: string;
  title: string;
  text: string;
}

export interface CrawlOptions {
  maxPages?: number;
  maxDepth?: number;
  /** Per-request timeout in ms. */
  fetchTimeoutMs?: number;
}

const MAX_HTML_BYTES = 1_500_000; // 1.5 MB per page cap
const USER_AGENT =
  'Mozilla/5.0 (compatible; ChatbotSaaSBot/1.0; +https://example.com/bot)';

/**
 * SSRF guard: reject URLs that point at localhost, private ranges, or
 * non-HTTP protocols so a tenant cannot use the crawler to probe internal
 * infrastructure (cloud metadata endpoints, internal admin panels, etc.).
 */
export function isForbiddenHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  // IPv4 literals in private / reserved ranges.
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a >= 224) return true; // multicast + reserved
  }
  // IPv6 literals — block them wholesale; public sites are reachable by name.
  if (host.includes(':')) return true;
  return false;
}

/** Normalize a URL for dedup: strip hash + query, drop trailing slash. */
export function normalizeUrl(raw: string, base?: string): string | null {
  try {
    const url = new URL(raw, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (isForbiddenHost(url.hostname)) return null;
    url.hash = '';
    url.search = '';
    let normalized = url.toString();
    if (normalized.endsWith('/')) normalized = normalized.slice(0, -1);
    return normalized;
  } catch {
    return null;
  }
}

const SKIP_EXTENSIONS =
  /\.(png|jpe?g|gif|webp|svg|ico|css|js|mjs|json|xml|rss|pdf|zip|gz|tar|mp3|mp4|webm|avi|mov|woff2?|ttf|eot|docx?|xlsx?|pptx?)$/i;

async function fetchHtml(url: string, timeoutMs: number): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return null; // timeout, DNS failure, connection refused — skip the page
  }

  if (!res.ok) return null;

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
    return null;
  }

  // If a redirect landed us somewhere forbidden, bail.
  try {
    if (isForbiddenHost(new URL(res.url).hostname)) return null;
  } catch {
    return null;
  }

  const html = await res.text();
  return html.length > MAX_HTML_BYTES ? html.slice(0, MAX_HTML_BYTES) : html;
}

function extractPage(html: string, url: string): { page: CrawledPage; links: string[] } {
  const $ = cheerio.load(html);
  $('script, style, noscript, svg, iframe, form, nav, footer, header, aside').remove();

  const title = $('title').first().text().trim().slice(0, 200) || url;

  const parts: string[] = [];
  $('h1, h2, h3, h4, h5, h6, p, li, td, th, blockquote, pre, dt, dd').each((_, el) => {
    const tag = el.tagName?.toLowerCase() ?? '';
    const text = $(el).clone().children('ul, ol, table, div').remove().end().text();
    const cleanText = text.replace(/\s+/g, ' ').trim();
    if (cleanText.length < 3) return;
    parts.push(/^h[1-6]$/.test(tag) ? `\n## ${cleanText}\n` : cleanText);
  });

  const links: string[] = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;
    const normalized = normalizeUrl(href, url);
    if (normalized && !SKIP_EXTENSIONS.test(normalized)) links.push(normalized);
  });

  return {
    page: { url, title, text: parts.join('\n').trim() },
    links,
  };
}

/**
 * Breadth-first crawl restricted to the start URL's hostname.
 * Sequential on purpose: it keeps memory flat in a serverless function and
 * is polite to the target site.
 */
export async function crawlSite(
  startUrl: string,
  options: CrawlOptions = {},
  onPage?: (page: CrawledPage) => Promise<void>
): Promise<CrawledPage[]> {
  const maxPages = options.maxPages ?? Number(process.env.CRAWL_MAX_PAGES ?? 15);
  const maxDepth = options.maxDepth ?? Number(process.env.CRAWL_MAX_DEPTH ?? 2);
  const fetchTimeoutMs = options.fetchTimeoutMs ?? 10_000;

  const start = normalizeUrl(startUrl);
  if (!start) throw new Error('Invalid or disallowed URL');
  const allowedHost = new URL(start).hostname;

  const visited = new Set<string>([start]);
  const queue: { url: string; depth: number }[] = [{ url: start, depth: 0 }];
  const pages: CrawledPage[] = [];

  while (queue.length > 0 && pages.length < maxPages) {
    const { url, depth } = queue.shift()!;

    const html = await fetchHtml(url, fetchTimeoutMs);
    if (!html) continue;

    const { page, links } = extractPage(html, url);

    if (page.text.length >= 100) {
      pages.push(page);
      if (onPage) await onPage(page);
    }

    if (depth < maxDepth) {
      for (const link of links) {
        if (visited.has(link)) continue;
        if (new URL(link).hostname !== allowedHost) continue; // internal pages only
        visited.add(link);
        queue.push({ url: link, depth: depth + 1 });
      }
    }
  }

  return pages;
}
