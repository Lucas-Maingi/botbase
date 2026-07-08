-- ============================================================================
-- Multi-tenant AI Chatbot SaaS — initial schema
--
-- Design notes
--  * Embedding dimension is 768: Gemini `text-embedding-004` outputs 768 dims
--    natively, and OpenAI `text-embedding-3-small` is called with
--    `dimensions: 768` so the two providers are hot-swappable without a
--    re-migration. If you change dimension, re-embed everything.
--  * Tenant isolation is enforced at THREE layers:
--      1. RLS policies (dashboard reads/writes with the user's JWT).
--      2. The `match_embeddings` function requires an explicit chatbot_id and
--         is not executable by anon/authenticated roles at all.
--      3. Every server-side query in the app filters by chatbot_id, and every
--         embedding/log row is tagged with both chatbot_id AND
--         organization_id.
-- ============================================================================

create extension if not exists vector;

-- ----------------------------------------------------------------------------
-- 1. organizations (tenants)
-- ----------------------------------------------------------------------------
create table public.organizations (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  name          text not null default 'My Company',
  plan          text not null default 'free' check (plan in ('free', 'pro', 'business')),
  -- Assistant replies allowed per calendar month (enforced in /api/chat/stream)
  message_limit integer not null default 500,
  created_at    timestamptz not null default now()
);

create index organizations_owner_id_idx on public.organizations (owner_id);

-- Auto-provision an organization the moment a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.organizations (owner_id, name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'company_name', ''), 'My Company')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. chatbots
-- ----------------------------------------------------------------------------
create table public.chatbots (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations (id) on delete cascade,
  name               text not null check (char_length(name) between 1 and 80),
  system_prompt      text not null default 'You are a friendly, professional support assistant. Answer questions using only the provided context. If the answer is not in the context, say you do not know and suggest contacting support.',
  welcome_message    text not null default 'Hi there! 👋 How can I help you today?',
  primary_color      text not null default '#4f46e5' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  avatar_url         text,
  is_active          boolean not null default true,
  temperature        real not null default 0.4 check (temperature >= 0 and temperature <= 1),
  max_context_chunks integer not null default 5 check (max_context_chunks between 1 and 10),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index chatbots_organization_id_idx on public.chatbots (organization_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger chatbots_set_updated_at
  before update on public.chatbots
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. chatbot_pages — one row per crawled URL / uploaded document
-- ----------------------------------------------------------------------------
create table public.chatbot_pages (
  id              uuid primary key default gen_random_uuid(),
  chatbot_id      uuid not null references public.chatbots (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- Crawled pages store the real URL; uploaded text uses "text://<title>"
  url             text not null,
  title           text,
  status          text not null default 'pending'
                  check (status in ('pending', 'processing', 'completed', 'failed')),
  error           text,
  chunk_count     integer not null default 0,
  created_at      timestamptz not null default now(),
  unique (chatbot_id, url)
);

create index chatbot_pages_chatbot_id_idx on public.chatbot_pages (chatbot_id);

-- ----------------------------------------------------------------------------
-- 4. embeddings — the RAG knowledge base
-- ----------------------------------------------------------------------------
create table public.embeddings (
  id              uuid primary key default gen_random_uuid(),
  chatbot_id      uuid not null references public.chatbots (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  page_id         uuid references public.chatbot_pages (id) on delete cascade,
  content         text not null,
  embedding       vector(768) not null,
  metadata        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

create index embeddings_chatbot_id_idx on public.embeddings (chatbot_id);
create index embeddings_page_id_idx on public.embeddings (page_id);

-- HNSW index for cosine similarity. Better recall than IVFFlat and no
-- training step required, so it works well from row #1.
create index embeddings_embedding_hnsw_idx
  on public.embeddings
  using hnsw (embedding vector_cosine_ops);

-- ----------------------------------------------------------------------------
-- 5. chat_logs — every message, for history + analytics
-- ----------------------------------------------------------------------------
create table public.chat_logs (
  id              uuid primary key default gen_random_uuid(),
  chatbot_id      uuid not null references public.chatbots (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  session_id      text not null check (char_length(session_id) between 8 and 64),
  role            text not null check (role in ('user', 'assistant')),
  content         text not null,
  tokens_used     integer not null default 0,
  created_at      timestamptz not null default now()
);

create index chat_logs_chatbot_session_idx
  on public.chat_logs (chatbot_id, session_id, created_at);
create index chat_logs_org_created_idx
  on public.chat_logs (organization_id, created_at);

-- ----------------------------------------------------------------------------
-- 6. Vector search — HARD-scoped to a single chatbot.
--    There is deliberately no variant of this function that searches across
--    chatbots or tenants.
-- ----------------------------------------------------------------------------
create or replace function public.match_embeddings(
  p_chatbot_id      uuid,
  p_query_embedding vector(768),
  p_match_count     integer default 5,
  p_min_similarity  real default 0.25
)
returns table (
  id         uuid,
  content    text,
  metadata   jsonb,
  similarity real
)
language sql
stable
set search_path = public
as $$
  select
    e.id,
    e.content,
    e.metadata,
    (1 - (e.embedding <=> p_query_embedding))::real as similarity
  from public.embeddings e
  where e.chatbot_id = p_chatbot_id
    and (1 - (e.embedding <=> p_query_embedding)) >= p_min_similarity
  order by e.embedding <=> p_query_embedding
  limit least(greatest(p_match_count, 1), 10);
$$;

-- Only the backend (service_role) may run vector search. Browser clients —
-- even authenticated dashboard users — never query vectors directly.
revoke execute on function public.match_embeddings(uuid, vector, integer, real)
  from public, anon, authenticated;
grant execute on function public.match_embeddings(uuid, vector, integer, real)
  to service_role;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security
--    The dashboard talks to Postgres with the user's JWT (anon key + session),
--    so these policies are the tenant wall for all first-party reads/writes.
--    The public chat/crawl APIs use the service role key server-side, which
--    bypasses RLS but ALWAYS filters by chatbot_id/organization_id in code.
-- ----------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.chatbots      enable row level security;
alter table public.chatbot_pages enable row level security;
alter table public.embeddings    enable row level security;
alter table public.chat_logs     enable row level security;

-- Reusable ownership check.
create or replace function public.is_org_owner(p_org_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1 from public.organizations o
    where o.id = p_org_id and o.owner_id = auth.uid()
  );
$$;

-- organizations
create policy "owners can view their organization"
  on public.organizations for select
  using (owner_id = auth.uid());

create policy "owners can update their organization"
  on public.organizations for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- chatbots
create policy "owners full access to their chatbots"
  on public.chatbots for all
  using (public.is_org_owner(organization_id))
  with check (public.is_org_owner(organization_id));

-- chatbot_pages (rows are created by the server; owners can view + delete)
create policy "owners can view their pages"
  on public.chatbot_pages for select
  using (public.is_org_owner(organization_id));

create policy "owners can delete their pages"
  on public.chatbot_pages for delete
  using (public.is_org_owner(organization_id));

-- embeddings (owners can view + delete; inserts happen via service role only)
create policy "owners can view their embeddings"
  on public.embeddings for select
  using (public.is_org_owner(organization_id));

create policy "owners can delete their embeddings"
  on public.embeddings for delete
  using (public.is_org_owner(organization_id));

-- chat_logs (owners can view + delete; inserts happen via service role only)
create policy "owners can view their chat logs"
  on public.chat_logs for select
  using (public.is_org_owner(organization_id));

create policy "owners can delete their chat logs"
  on public.chat_logs for delete
  using (public.is_org_owner(organization_id));
