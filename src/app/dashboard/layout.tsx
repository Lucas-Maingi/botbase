import { Bot } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SignOutButton } from '@/components/dashboard/sign-out-button';
import { createClient } from '@/lib/supabase/server';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: org } = await supabase
    .from('organizations')
    .select('name, plan')
    .eq('owner_id', user.id)
    .single();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Bot size={18} />
            </span>
            Botbase
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-gray-500 sm:inline">
              {org?.name ?? 'My Company'}
              <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs uppercase text-gray-500">
                {org?.plan ?? 'free'}
              </span>
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
