import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Service-role client. BYPASSES RLS — server-side only, and every query made
 * with it MUST filter by chatbot_id / organization_id explicitly.
 *
 * Used by: the public chat API (end customers have no Supabase session),
 * the ingestion pipeline (bulk embedding inserts), and the widget config API.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable'
    );
  }
  return createSupabaseClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
