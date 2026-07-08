import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/**
 * Update chatbot settings/appearance. Runs with the user's client so RLS is
 * the tenancy gate. Only whitelisted fields are writable.
 */
export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  if (!isUuid(params.id)) {
    return NextResponse.json({ error: 'Invalid chatbot id' }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};

  if (typeof body.name === 'string') {
    const name = body.name.trim();
    if (name.length === 0 || name.length > 80) {
      return NextResponse.json({ error: 'name must be 1–80 chars' }, { status: 400 });
    }
    updates.name = name;
  }
  if (typeof body.system_prompt === 'string') {
    if (body.system_prompt.length > 4000) {
      return NextResponse.json({ error: 'system_prompt too long (max 4000)' }, { status: 400 });
    }
    updates.system_prompt = body.system_prompt;
  }
  if (typeof body.welcome_message === 'string') {
    if (body.welcome_message.length > 500) {
      return NextResponse.json({ error: 'welcome_message too long (max 500)' }, { status: 400 });
    }
    updates.welcome_message = body.welcome_message;
  }
  if (typeof body.primary_color === 'string') {
    if (!HEX_COLOR_RE.test(body.primary_color)) {
      return NextResponse.json({ error: 'primary_color must be #rrggbb' }, { status: 400 });
    }
    updates.primary_color = body.primary_color;
  }
  if (typeof body.avatar_url === 'string' || body.avatar_url === null) {
    const avatar = body.avatar_url;
    if (typeof avatar === 'string' && avatar.length > 0 && !/^https:\/\//.test(avatar)) {
      return NextResponse.json({ error: 'avatar_url must be an https URL' }, { status: 400 });
    }
    updates.avatar_url = avatar === '' ? null : avatar;
  }
  if (typeof body.is_active === 'boolean') {
    updates.is_active = body.is_active;
  }
  if (typeof body.temperature === 'number') {
    if (body.temperature < 0 || body.temperature > 1) {
      return NextResponse.json({ error: 'temperature must be 0–1' }, { status: 400 });
    }
    updates.temperature = body.temperature;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
  }

  const supabase = createClient();
  const { data, error } = await supabase
    .from('chatbots')
    .update(updates)
    .eq('id', params.id)
    .select('id')
    .single();

  // RLS returns zero rows for other tenants' bots → same 404 as nonexistent.
  if (error || !data) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

/** Delete a chatbot; pages/embeddings/logs cascade in the database. */
export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } }
) {
  if (!isUuid(params.id)) {
    return NextResponse.json({ error: 'Invalid chatbot id' }, { status: 400 });
  }

  const supabase = createClient();
  const { data, error } = await supabase
    .from('chatbots')
    .delete()
    .eq('id', params.id)
    .select('id');

  if (error || !data || data.length === 0) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
