import type { Metadata } from 'next';
import { NameReview } from '@/components/NameReview';

export const metadata: Metadata = { title: 'Names · Catechesis', robots: { index: false, follow: false } };

/** Reviewing usernames, for us only. Cloudflare Access asks who you are before this loads; the page itself holds no names. */
export default function AdminPage() {
  return (
    <main className="mx-auto min-h-[100dvh] max-w-[560px] bg-page px-6 pb-10 pt-6">
      <NameReview />
    </main>
  );
}
