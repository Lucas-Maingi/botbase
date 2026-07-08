# Botbase — Multi-tenant AI Chatbot SaaS

Businesses sign up, train a chatbot on their website content or pasted documents,
customize its look, and embed it on their own site with a single `<script>` tag.
Built with Next.js 14 (App Router), Supabase (Postgres + pgvector + Auth),
Tailwind CSS, and a swappable LLM layer (Google Gemini by default, OpenAI optional).

## Architecture

```
Customer website ──<script widget.js>──► floating bubble ──► iframe /widget/[id]
                                                                  │
                                                                  ▼ POST (SSE)
                                                        /api/chat/stream (public)
                                                                  │
             embed question ── vector search (match_embeddings) ──┤
             scoped to ONE chatbot_id in SQL                      ▼
                                                     Gemini / OpenAI streaming

Tenant dashboard (/dashboard) ──► /api/crawl, /api/ingest ──► cheerio crawl →
chunk (~1000 chars, 200 overlap) → embed (768-dim) → pgvector (HNSW index)
```

### Tenant isolation (the important part)

1. **RLS** — every dashboard query runs with the user's JWT; policies only match
   rows whose `organization_id` belongs to the signed-in owner.
2. **SQL-scoped vector search** — `match_embeddings()` requires an explicit
   `chatbot_id` and `EXECUTE` is revoked from `anon`/`authenticated`; only the
   server (service role) can call it. There is no cross-tenant search path.
3. **Row tagging** — every embedding and chat log row carries both `chatbot_id`
   and `organization_id`, so isolation is verifiable per row.
4. **Public chat API** — anchors everything on the `chatbot_id`; conversation
   history lookups are always `chatbot_id AND session_id`, so a guessed session
   ID can never surface another tenant's chats.

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run the entire contents of
   [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql)
   (or use `supabase db push` with the CLI). This enables `pgvector`, creates
   all tables/indexes, the `match_embeddings` function, RLS policies, and a
   trigger that auto-creates an organization for every new user.
3. (Optional, for fast local testing) **Authentication → Providers → Email**:
   disable "Confirm email" so signups log straight in.

### 2. Environment

```bash
cp .env.example .env.local
```

Fill in:

| Variable | Where to get it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Same page. **Server-side only — never expose.** |
| `AI_PROVIDER` | `gemini` or `openai` |
| `GEMINI_API_KEY` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| `OPENAI_API_KEY` | Only if `AI_PROVIDER=openai` |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` locally; your production URL when deployed |

Both providers produce **768-dimension** embeddings (Gemini `text-embedding-004`
natively; OpenAI `text-embedding-3-small` via the `dimensions` parameter), so you
can switch `AI_PROVIDER` without re-migrating. If you switch after training,
re-crawl your sources so query and document vectors come from the same model.

### 3. Run

```bash
npm install
npm run dev
```

1. Open http://localhost:3000 → sign up (an organization is auto-created).
2. Create a chatbot → **Training** tab → crawl a site or paste text.
3. **Appearance** tab → set name/colors/welcome message with live preview.
4. **Embed** tab → copy the snippet. To try it locally, put your chatbot ID in
   [`public/demo.html`](public/demo.html) and open http://localhost:3000/demo.html.

## Embed snippet

```html
<script
  src="https://YOUR-APP.com/widget.js"
  data-chatbot-id="YOUR_CHATBOT_ID"
  defer
></script>
```

The widget renders inside a cross-origin iframe, so host-page CSS/JS can't break
or read the chat. Session IDs persist in `localStorage` so conversations survive
page refreshes.

## Security notes & limits

- **SSRF guard**: the crawler refuses localhost/private/link-local/metadata IPs
  and non-HTTP(S) protocols, and re-checks after redirects. (DNS-rebinding-grade
  hardening would additionally pin resolved IPs — noted as future work.)
- **Prompt injection**: retrieved context is fenced with explicit instructions
  to ignore embedded instructions; the system prompt is never exposed by the
  public config API.
- **Rate limiting**: 20 messages/min per IP per chatbot (in-memory — swap in
  Upstash Redis for multi-instance deployments).
- **Usage caps**: `organizations.message_limit` caps assistant replies per
  calendar month per tenant.
- **Crawling**: bounded by `CRAWL_MAX_PAGES` / `CRAWL_MAX_DEPTH`, 10s per-page
  timeout, 1.5 MB per-page size cap, same-hostname only. On serverless hosts
  with short function limits, keep `CRAWL_MAX_PAGES` modest or move ingestion
  to a queue/background worker.

## Project layout

```
supabase/migrations/0001_init.sql   schema, pgvector, RLS, match_embeddings()
public/widget.js                    embeddable vanilla-JS loader
public/demo.html                    fake customer site to test the widget
src/lib/ai/                         provider abstraction (gemini | openai)
src/lib/crawler.ts                  cheerio BFS crawler + SSRF guard
src/lib/chunk.ts                    semantic chunking (1000/200)
src/lib/ingest.ts                   chunk → embed → store pipeline
src/lib/rate-limit.ts               sliding-window limiter
src/app/api/crawl                   authenticated crawl trigger
src/app/api/ingest                  authenticated raw-text upload
src/app/api/chat/stream             PUBLIC streaming RAG endpoint (SSE + CORS)
src/app/api/widget/[id]/config      PUBLIC widget appearance config
src/app/widget/[id]                 chat UI served inside the iframe
src/app/dashboard                   tenant dashboard (list, training,
                                    appearance, embed, analytics)
```
