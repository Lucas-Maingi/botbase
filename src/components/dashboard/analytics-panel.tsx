'use client';

import { BookOpen, Coins, MessageSquare, Users } from 'lucide-react';
import type { LogEntry, Stats } from '@/components/dashboard/chatbot-tabs';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function AnalyticsPanel({
  stats,
  recentLogs,
}: {
  stats: Stats;
  recentLogs: LogEntry[];
}) {
  const cards = [
    { icon: Users, label: 'Conversations', value: stats.conversations.toLocaleString() },
    { icon: MessageSquare, label: 'Messages', value: stats.messages.toLocaleString() },
    { icon: Coins, label: 'Tokens used (est.)', value: stats.tokens.toLocaleString() },
    { icon: BookOpen, label: 'Sources trained', value: stats.pagesTrained.toLocaleString() },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ icon: Icon, label, value }) => (
          <Card key={label}>
            <CardContent className="flex items-center gap-3 p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Icon size={18} />
              </span>
              <div>
                <p className="text-2xl font-bold leading-tight">{value}</p>
                <p className="text-xs text-gray-500">{label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent messages</CardTitle>
          <CardDescription>The latest 20 messages across all sessions.</CardDescription>
        </CardHeader>
        <CardContent>
          {recentLogs.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-400">
              No conversations yet. Embed the widget and say hello!
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {recentLogs.map((log, i) => (
                <li key={i} className="flex items-start gap-3 py-3">
                  <Badge variant={log.role === 'user' ? 'muted' : 'default'}>
                    {log.role === 'user' ? 'Visitor' : 'Bot'}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm text-gray-700">{log.content}</p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      Session {log.sessionId.slice(0, 8)} ·{' '}
                      {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
