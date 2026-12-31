import { notFound } from 'next/navigation';
import WindowTest from '@/components/WindowTest';

export const metadata = { title: 'Window test', robots: { index: false, follow: false } };

/** Development only: its buttons replace the progress on the device. */
export default function WindowTestPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <WindowTest />;
}
