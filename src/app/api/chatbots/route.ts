import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Create a chatbot for the caller's organization. RLS enforces tenancy. */
export async function POST(request: Request) {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { name?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length === 0 || name.length > 80) {
    return NextResponse.json({ error: 'name is required (max 80 chars)' }, { status: 400 });
  }

  const { data: org } = await supabase
    .from('organizations')
    .select('id')
    .eq('owner_id', user.id)
    .single();
  if (!org) {
    return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
  }

  const { data: chatbot, error } = await supabase
    .from('chatbots')
    .insert({ organization_id: org.id, name })
    .select('id, name')
    .single();

  if (error || !chatbot) {
    return NextResponse.json(
      { error: error?.message ?? 'Failed to create chatbot' },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, chatbot }, { status: 201 });
}
