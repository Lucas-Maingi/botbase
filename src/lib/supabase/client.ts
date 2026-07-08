'use client';

import { createBrowserClient } from '@supabase/ssr';

/** Browser client — anon key + user session. All queries go through RLS. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
