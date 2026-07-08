'use client';

import { useState } from 'react';
import { AnalyticsPanel } from '@/components/dashboard/analytics-panel';
import { AppearancePanel } from '@/components/dashboard/appearance-panel';
import { EmbedPanel } from '@/components/dashboard/embed-panel';
import { TrainingPanel } from '@/components/dashboard/training-panel';
import { cn } from '@/lib/utils';

export interface ChatbotData {
  id: string;
  name: string;
  system_prompt: string;
  welcome_message: string;
  primary_color: string;
  avatar_url: string | null;
  is_active: boolean;
  temperature: number;
}

export interface PageData {
  id: string;
  url: string;
  title: string | null;
  status: string;
  error: string | null;
  chunk_count: number;
  created_at: string;
}

export interface Stats {
  conversations: number;
  messages: number;
  tokens: number;
  pagesTrained: number;
}

export interface LogEntry {
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

const TABS = ['Training', 'Appearance', 'Embed', 'Analytics'] as const;
type Tab = (typeof TABS)[number];

export function ChatbotTabs({
  chatbot,
  pages,
  stats,
  recentLogs,
  appUrl,
}: {
  chatbot: ChatbotData;
  pages: PageData[];
  stats: Stats;
  recentLogs: LogEntry[];
  appUrl: string;
}) {
  const [tab, setTab] = useState<Tab>('Training');

  return (
    <div>
      <div className="mb-6 flex gap-1 rounded-lg border border-gray-200 bg-white p-1">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'flex-1 rounded-md px-3 py-2 text-sm font-medium transition',
              tab === t ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:bg-gray-100'
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'Training' && <TrainingPanel chatbotId={chatbot.id} pages={pages} />}
      {tab === 'Appearance' && <AppearancePanel chatbot={chatbot} />}
      {tab === 'Embed' && <EmbedPanel chatbotId={chatbot.id} appUrl={appUrl} />}
      {tab === 'Analytics' && <AnalyticsPanel stats={stats} recentLogs={recentLogs} />}
    </div>
  );
}
