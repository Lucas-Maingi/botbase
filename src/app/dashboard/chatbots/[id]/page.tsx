import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChatbotTabs } from '@/components/dashboard/chatbot-tabs';
import { Badge } from '@/components/ui/badge';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function ChatbotDetailPage({
  params,
}: {
  params: { id: string };
}) {
  if (!isUuid(params.id)) notFound();

  const supabase = createClient();

  // Every query below runs with the user's JWT — RLS guarantees this page can
  // only ever show the signed-in tenant's own data.
  const { data: chatbot } = await supabase
    .from('chatbots')
    .select(
      'id, name, system_prompt, welcome_message, primary_color, avatar_url, is_active, temperature, created_at'
    )
    .eq('id', params.id)
    .single();
  if (!chatbot) notFound();

  const [{ data: pages }, { data: logs }, { count: messageCount }] = await Promise.all([
    supabase
      .from('chatbot_pages')
      .select('id, url, title, status, error, chunk_count, created_at')
      .eq('chatbot_id', chatbot.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('chat_logs')
      .select('session_id, role, content, tokens_used, created_at')
      .eq('chatbot_id', chatbot.id)
      .order('created_at', { ascending: false })
      .limit(1000),
    supabase
      .from('chat_logs')
      .select('id', { count: 'exact', head: true })
      .eq('chatbot_id', chatbot.id),
  ]);

  const logRows = logs ?? [];
  const stats = {
    conversations: new Set(logRows.map((l) => l.session_id)).size,
    messages: messageCount ?? logRows.length,
    tokens: logRows.reduce((sum, l) => sum + (l.tokens_used ?? 0), 0),
    pagesTrained: (pages ?? []).filter((p) => p.status === 'completed').length,
  };

  const recentLogs = logRows.slice(0, 20).map((l) => ({
    sessionId: l.session_id,
    role: l.role as 'user' | 'assistant',
    content: l.content,
    createdAt: l.created_at,
  }));

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

  return (
    <div>
      <div className="mb-6">
        <Link
          href="/dashboard"
          className="mb-3 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"
        >
          <ArrowLeft size={14} /> All chatbots
        </Link>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">{chatbot.name}</h1>
          <Badge variant={chatbot.is_active ? 'success' : 'muted'}>
            {chatbot.is_active ? 'Active' : 'Paused'}
          </Badge>
        </div>
      </div>

      <ChatbotTabs
        chatbot={chatbot}
        pages={pages ?? []}
        stats={stats}
        recentLogs={recentLogs}
        appUrl={appUrl}
      />
    </div>
  );
}
