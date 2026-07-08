import { WidgetChat } from '@/components/widget/chat';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/utils';

export const dynamic = 'force-dynamic';

/**
 * The page rendered INSIDE the widget iframe on customers' sites.
 * Public by design; exposes only presentation fields. It is intentionally
 * excluded from the auth middleware matcher.
 */
export default async function WidgetPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { session?: string };
}) {
  const fallback = (message: string) => (
    <div className="flex h-screen items-center justify-center bg-white p-6 text-center text-sm text-gray-500">
      {message}
    </div>
  );

  if (!isUuid(params.id)) return fallback('This chat widget is misconfigured.');

  const admin = createAdminClient();
  const { data: chatbot } = await admin
    .from('chatbots')
    .select('id, name, welcome_message, primary_color, avatar_url, is_active')
    .eq('id', params.id)
    .single();

  if (!chatbot || !chatbot.is_active) {
    return fallback('This chat is currently unavailable.');
  }

  return (
    <WidgetChat
      chatbotId={chatbot.id}
      name={chatbot.name}
      welcomeMessage={chatbot.welcome_message}
      primaryColor={chatbot.primary_color}
      avatarUrl={chatbot.avatar_url}
      initialSessionId={searchParams.session ?? null}
    />
  );
}
