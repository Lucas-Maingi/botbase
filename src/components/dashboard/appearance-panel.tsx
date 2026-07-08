'use client';

import { Loader2, Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ChatbotData } from '@/components/dashboard/chatbot-tabs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export function AppearancePanel({ chatbot }: { chatbot: ChatbotData }) {
  const router = useRouter();
  const [name, setName] = useState(chatbot.name);
  const [welcomeMessage, setWelcomeMessage] = useState(chatbot.welcome_message);
  const [primaryColor, setPrimaryColor] = useState(chatbot.primary_color);
  const [avatarUrl, setAvatarUrl] = useState(chatbot.avatar_url ?? '');
  const [systemPrompt, setSystemPrompt] = useState(chatbot.system_prompt);
  const [isActive, setIsActive] = useState(chatbot.is_active);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(`/api/chatbots/${chatbot.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          welcome_message: welcomeMessage,
          primary_color: primaryColor,
          avatar_url: avatarUrl.trim() === '' ? null : avatarUrl.trim(),
          system_prompt: systemPrompt,
          is_active: isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Save failed');
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Settings form */}
      <Card>
        <CardHeader>
          <CardTitle>Widget settings</CardTitle>
          <CardDescription>Changes apply to the live preview instantly.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ap-name">Bot name</Label>
              <Input
                id="ap-name"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ap-welcome">Welcome message</Label>
              <Textarea
                id="ap-welcome"
                rows={2}
                maxLength={500}
                value={welcomeMessage}
                onChange={(e) => setWelcomeMessage(e.target.value)}
              />
            </div>

            <div className="flex items-end gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ap-color">Brand color</Label>
                <input
                  id="ap-color"
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-10 w-14 cursor-pointer rounded-lg border border-gray-300 bg-white p-1"
                />
              </div>
              <Input
                aria-label="Brand color hex"
                value={primaryColor}
                maxLength={7}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="w-28 font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ap-avatar">Avatar URL (optional, https)</Label>
              <Input
                id="ap-avatar"
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://yourcompany.com/logo.png"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ap-prompt">System instructions</Label>
              <Textarea
                id="ap-prompt"
                rows={5}
                maxLength={4000}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
              />
              <p className="text-xs text-gray-400">
                Tone, boundaries, escalation rules — e.g. “Always answer in French. For
                billing issues, direct users to billing@acme.com.”
              </p>
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 accent-indigo-600"
              />
              Widget is active on customer sites
            </label>

            {error && <p className="text-sm text-red-600">{error}</p>}
            {saved && <p className="text-sm text-green-700">Saved.</p>}

            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Saving…
                </>
              ) : (
                'Save changes'
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Live preview */}
      <div>
        <p className="mb-3 text-sm font-medium text-gray-700">Live preview</p>
        <div className="relative flex h-[520px] items-end justify-end rounded-xl border border-dashed border-gray-300 bg-gray-100 p-5">
          {/* Chat window mock */}
          <div className="absolute bottom-24 right-5 flex h-[400px] w-[300px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div
              className="flex items-center gap-2.5 px-4 py-3 text-white"
              style={{ backgroundColor: primaryColor }}
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-xs font-bold">
                  {(name || 'B').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-sm font-semibold leading-tight">{name || 'Your bot'}</p>
                <p className="text-[11px] text-white/80">Typically replies instantly</p>
              </div>
            </div>
            <div className="flex-1 space-y-2 overflow-hidden p-3">
              <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-gray-100 px-3 py-2 text-xs leading-relaxed text-gray-800">
                {welcomeMessage || 'Hi there!'}
              </div>
              <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm px-3 py-2 text-xs leading-relaxed text-white" style={{ backgroundColor: primaryColor }}>
                What are your opening hours?
              </div>
            </div>
            <div className="flex items-center gap-2 border-t border-gray-100 p-2.5">
              <div className="flex-1 rounded-full border border-gray-200 px-3 py-1.5 text-xs text-gray-400">
                Type your message…
              </div>
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: primaryColor }}
              >
                <Send size={12} />
              </span>
            </div>
          </div>
          {/* Bubble mock */}
          <span
            className="flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl"
            style={{ backgroundColor: primaryColor }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </span>
        </div>
      </div>
    </div>
  );
}
