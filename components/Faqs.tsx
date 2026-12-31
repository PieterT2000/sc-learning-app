import { ChevronRight } from 'lucide-react';
import { walk } from '@/lib/tips';

/**
 * Settings > FAQs. Each answer has a button to the page it is about, which presses its own way there (`way`, by data-tip
 * name) so people see where the page lives. A way that starts on Home leaves Settings first.
 */
const FAQS: { ask: string; answer: string; page: string; way: string[]; home?: boolean }[] = [
  { ask: 'Where can I read the whole catechism?', answer: 'Tap twice to open a question', page: 'Catechism Reference', way: ['reference'], home: true },
  { ask: 'How do I choose what to learn?', answer: 'Choose a category to practise it', page: 'Categories', way: ['categories'], home: true },
  { ask: 'Can I change how I am taught?', answer: 'Choose how much feedback you get and how you answer.', page: 'Learning options', way: ['options'] },
  { ask: 'How do I show someone my window?', answer: 'Share from the window page using the icon in the top right', page: 'Share your window', way: ['window', 'share'], home: true },
  { ask: 'How do I keep my window on every device?', answer: 'To sync progress, get a code and use it on all your devices. Keep the code safe: we cannot replace it.', page: 'Sync across devices', way: ['sync'] },
  { ask: 'What happens to my voice?', answer: 'Voice recordings are sent to Cloudflare to be transcribed', page: 'Privacy policy', way: ['privacy'] },
];

export function Faqs({ onLeave }: { /** Closes this sheet, and Settings too if the way starts on Home. */ onLeave: (home: boolean) => void }) {
  return (
    <div className="mt-2">
      {FAQS.map((f) => (
        <details key={f.ask} name="faq" className="group border-b border-line">
          <summary className="press-tint flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-base text-ink [&::-webkit-details-marker]:hidden">
            {f.ask}
            <ChevronRight size={18} strokeWidth={2.25} aria-hidden className="flex-none text-accent transition-transform group-open:rotate-90" />
          </summary>
          <p className="text-[15px] leading-relaxed text-[#444]">{f.answer}</p>
          <button
            onClick={() => {
              onLeave(!!f.home);
              walk(f.way);
            }}
            className="mb-3 mt-1.5 flex cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 py-1.5 text-[15px] font-semibold text-accent"
          >
            {f.page}
            <ChevronRight size={16} strokeWidth={2.25} aria-hidden />
          </button>
        </details>
      ))}
    </div>
  );
}
