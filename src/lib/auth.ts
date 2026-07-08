import { createClient } from '@/lib/supabase/server';

export interface ChatbotOwnership {
  userId: string;
  organizationId: string;
  chatbotId: string;
}

/**
 * Verify the current session owns `chatbotId`.
 *
 * The lookup runs with the USER's client, so RLS itself does the ownership
 * check — if the row comes back, the tenant owns it. Returns null when
 * unauthenticated or not the owner (deliberately indistinguishable, so the
 * API doesn't leak which chatbot IDs exist).
 */
export async function requireChatbotOwnership(
  chatbotId: string
): Promise<ChatbotOwnership | null> {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: chatbot } = await supabase
    .from('chatbots')
    .select('id, organization_id')
    .eq('id', chatbotId)
    .single();

  if (!chatbot) return null;

  return {
    userId: user.id,
    organizationId: chatbot.organization_id,
    chatbotId: chatbot.id,
  };
}
