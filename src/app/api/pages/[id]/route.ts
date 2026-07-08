import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/utils';

export const dynamic = 'force-dynamic';

/**
 * Remove a trained source. Deleting the page cascades to its embeddings.
 * Runs with the user's client — RLS guarantees the row belongs to them.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } }
) {
  if (!isUuid(params.id)) {
    return NextResponse.json({ error: 'Invalid page id' }, { status: 400 });
  }

  const supabase = createClient();
  const { data, error } = await supabase
    .from('chatbot_pages')
    .delete()
    .eq('id', params.id)
    .select('id');

  if (error || !data || data.length === 0) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
