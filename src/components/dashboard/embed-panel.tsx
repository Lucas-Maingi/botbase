'use client';

import { Check, Copy, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function EmbedPanel({ chatbotId, appUrl }: { chatbotId: string; appUrl: string }) {
  const [copied, setCopied] = useState(false);

  const snippet = `<script\n  src="${appUrl}/widget.js"\n  data-chatbot-id="${chatbotId}"\n  defer\n></script>`;

  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked — the user can still select the text manually.
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Embed on your website</CardTitle>
          <CardDescription>
            Paste this snippet just before the closing <code>&lt;/body&gt;</code> tag of
            any page. The floating chat bubble appears in the bottom-right corner.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <pre className="overflow-x-auto rounded-lg bg-gray-900 p-4 text-sm leading-relaxed text-gray-100">
            <code>{snippet}</code>
          </pre>
          <div className="flex gap-2">
            <Button onClick={() => void copySnippet()}>
              {copied ? (
                <>
                  <Check size={15} /> Copied
                </>
              ) : (
                <>
                  <Copy size={15} /> Copy snippet
                </>
              )}
            </Button>
            <Button variant="outline" onClick={() => window.open(`/widget/${chatbotId}`, '_blank')}>
              <ExternalLink size={15} /> Open chat directly
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How it works</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-gray-600">
            <li>The script injects a chat bubble and lazy-loads the chat in an iframe, so your customer&apos;s site styles can never break it.</li>
            <li>Conversations keep their history across page refreshes via a session ID stored in the visitor&apos;s browser.</li>
            <li>Only this chatbot&apos;s trained content is ever used to answer — data is isolated per chatbot at the database level.</li>
            <li>Pause the widget any time from the Appearance tab; the bubble simply stops answering.</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
