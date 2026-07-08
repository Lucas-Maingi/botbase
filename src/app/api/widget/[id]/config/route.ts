import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * PUBLIC widget bootstrap config. Exposes ONLY presentation fields — never
 * the system prompt, limits, or anything tenant-internal.
 */
export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  if (!isUuid(params.id)) {
    return new Response(JSON.stringify({ error: 'Invalid chatbot id' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const admin = createAdminClient();
  const { data: chatbot } = await admin
    .from('chatbots')
    .select('id, name, welcome_message, primary_color, avatar_url, is_active')
    .eq('id', params.id)
    .single();

  if (!chatbot || !chatbot.is_active) {
    return new Response(JSON.stringify({ error: 'Not found' }), {
      status: 404,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  return new Response(
    JSON.stringify({
      id: chatbot.id,
      name: chatbot.name,
      welcomeMessage: chatbot.welcome_message,
      primaryColor: chatbot.primary_color,
      avatarUrl: chatbot.avatar_url,
    }),
    {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=60',
      },
    }
  );
}
