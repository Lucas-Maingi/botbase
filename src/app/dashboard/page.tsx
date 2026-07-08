import { Bot, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { CreateChatbotButton } from '@/components/dashboard/create-chatbot-button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = createClient();

  // RLS scopes this to the signed-in tenant automatically.
  const { data: chatbots } = await supabase
    .from('chatbots')
    .select('id, name, is_active, primary_color, created_at')
    .order('created_at', { ascending: false });

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Chatbots</h1>
          <p className="text-sm text-gray-500">
            Create a bot, train it on your content, embed it on your site.
          </p>
        </div>
        <CreateChatbotButton />
      </div>

      {!chatbots || chatbots.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <Bot size={24} />
          </div>
          <p className="font-medium">No chatbots yet</p>
          <p className="max-w-sm text-sm text-gray-500">
            Create your first chatbot, then point it at your website to train it.
          </p>
          <CreateChatbotButton />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {chatbots.map((bot) => (
            <Link key={bot.id} href={`/dashboard/chatbots/${bot.id}`}>
              <Card className="h-full transition hover:border-indigo-300 hover:shadow-md">
                <CardHeader className="flex-row items-center gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
                    style={{ backgroundColor: bot.primary_color }}
                  >
                    <MessageSquare size={18} />
                  </span>
                  <div className="min-w-0">
                    <CardTitle className="truncate">{bot.name}</CardTitle>
                    <p className="mt-1 text-xs text-gray-400">
                      Created {new Date(bot.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </CardHeader>
                <CardContent>
                  <Badge variant={bot.is_active ? 'success' : 'muted'}>
                    {bot.is_active ? 'Active' : 'Paused'}
                  </Badge>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
