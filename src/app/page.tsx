import { ArrowRight, Bot, Globe, Palette } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function LandingPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect('/dashboard');

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-6 text-center">
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white">
        <Bot size={28} />
      </div>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
        Your website, answering questions <span className="text-indigo-600">24/7</span>
      </h1>
      <p className="mt-4 max-w-xl text-lg text-gray-600">
        Train an AI chatbot on your site content in minutes, customize it to match your
        brand, and embed it anywhere with a single script tag.
      </p>
      <Link
        href="/login"
        className="mt-8 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 font-medium text-white transition hover:bg-indigo-700"
      >
        Get started free <ArrowRight size={18} />
      </Link>

      <div className="mt-16 grid gap-6 text-left sm:grid-cols-3">
        {[
          { icon: Globe, title: 'Train on your site', body: 'Paste a URL — we crawl, chunk, and embed your content automatically.' },
          { icon: Palette, title: 'Match your brand', body: 'Colors, avatar, welcome message, and behavior — all customizable live.' },
          { icon: Bot, title: 'Embed anywhere', body: 'One script tag adds a floating chat bubble to any website.' },
        ].map(({ icon: Icon, title, body }) => (
          <div key={title} className="rounded-xl border border-gray-200 bg-white p-5">
            <Icon className="mb-3 text-indigo-600" size={22} />
            <h3 className="font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-gray-600">{body}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
