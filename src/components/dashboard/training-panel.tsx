'use client';

import { FileText, Globe, Loader2, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { PageData } from '@/components/dashboard/chatbot-tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

function statusVariant(status: string): 'success' | 'warning' | 'error' | 'muted' {
  switch (status) {
    case 'completed':
      return 'success';
    case 'processing':
    case 'pending':
      return 'warning';
    case 'failed':
      return 'error';
    default:
      return 'muted';
  }
}

export function TrainingPanel({
  chatbotId,
  pages,
}: {
  chatbotId: string;
  pages: PageData[];
}) {
  const router = useRouter();

  const [url, setUrl] = useState('');
  const [crawling, setCrawling] = useState(false);
  const [crawlResult, setCrawlResult] = useState<string | null>(null);
  const [crawlError, setCrawlError] = useState<string | null>(null);

  const [docTitle, setDocTitle] = useState('');
  const [docText, setDocText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleCrawl(e: React.FormEvent) {
    e.preventDefault();
    setCrawling(true);
    setCrawlError(null);
    setCrawlResult(null);
    try {
      const res = await fetch('/api/crawl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatbotId, url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Crawl failed');
      setCrawlResult(
        `Trained on ${data.pagesProcessed} page${data.pagesProcessed === 1 ? '' : 's'} (${data.totalChunks} chunks).`
      );
      setUrl('');
      router.refresh();
    } catch (err) {
      setCrawlError(err instanceof Error ? err.message : 'Crawl failed');
    } finally {
      setCrawling(false);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setUploading(true);
    setUploadError(null);
    try {
      const res = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatbotId, title: docTitle, text: docText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Upload failed');
      setDocTitle('');
      setDocText('');
      router.refresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(pageId: string) {
    setDeletingId(pageId);
    try {
      await fetch(`/api/pages/${pageId}`, { method: 'DELETE' });
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Crawl a website */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe size={16} className="text-indigo-600" /> Train from a website
            </CardTitle>
            <CardDescription>
              We crawl internal pages, extract the text, and index it for your bot.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCrawl} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="crawl-url">Website URL</Label>
                <Input
                  id="crawl-url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yourcompany.com"
                  disabled={crawling}
                />
              </div>
              {crawlError && <p className="text-sm text-red-600">{crawlError}</p>}
              {crawlResult && <p className="text-sm text-green-700">{crawlResult}</p>}
              <Button type="submit" disabled={crawling || !url.trim()}>
                {crawling ? (
                  <>
                    <Loader2 size={15} className="animate-spin" /> Crawling &amp;
                    embedding… this can take a minute
                  </>
                ) : (
                  'Start crawl'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Paste text */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText size={16} className="text-indigo-600" /> Train from text
            </CardTitle>
            <CardDescription>
              Paste FAQs, policies, or any document content directly.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpload} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="doc-title">Title</Label>
                <Input
                  id="doc-title"
                  required
                  maxLength={120}
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Shipping & returns policy"
                  disabled={uploading}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-text">Content</Label>
                <Textarea
                  id="doc-text"
                  required
                  rows={5}
                  value={docText}
                  onChange={(e) => setDocText(e.target.value)}
                  placeholder="Paste your document text here (min 50 characters)…"
                  disabled={uploading}
                />
              </div>
              {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}
              <Button type="submit" disabled={uploading || docText.trim().length < 50}>
                {uploading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" /> Embedding…
                  </>
                ) : (
                  'Add to knowledge base'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Trained sources */}
      <Card>
        <CardHeader>
          <CardTitle>Knowledge base ({pages.length} sources)</CardTitle>
          <CardDescription>
            Everything your chatbot can answer questions about.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pages.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-400">
              No sources yet — crawl a website or paste some text above.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {pages.map((page) => (
                <li key={page.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {page.title || page.url}
                    </p>
                    <p className="truncate text-xs text-gray-400">
                      {page.url.startsWith('text://') ? 'Uploaded text' : page.url}
                      {page.status === 'completed' && ` · ${page.chunk_count} chunks`}
                      {page.error && ` · ${page.error}`}
                    </p>
                  </div>
                  <Badge variant={statusVariant(page.status)}>{page.status}</Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete source"
                    disabled={deletingId === page.id}
                    onClick={() => void handleDelete(page.id)}
                  >
                    {deletingId === page.id ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Trash2 size={15} className="text-gray-400 hover:text-red-500" />
                    )}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
