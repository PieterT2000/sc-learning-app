const SLOGAN = 'Memorise the Westminster Shorter Catechism aloud';
// Draft wording, for John to replace.
const CATECHISM = 'The Westminster Shorter Catechism was written in 1647 to teach the Christian faith by question and answer. People have learned it by heart ever since.';
const STEPS = [
  { img: 'home', alt: 'The home screen, with the window', text: 'Open it, and start on the questions you need next.' },
  { img: 'listening', alt: 'A question on screen while the app listens', text: 'It asks the question. You say the answer out loud.' },
  { img: 'result', alt: 'A Bronze answer, with the missed words marked', text: 'It shows the words you missed, and gives you a grade.' },
];
const FACTS = ['All 107 questions and answers', 'Free, with no sign-up', 'Works on any phone'];

/**
 * The reverse side of the flyer as a page, at /#about. Nothing in the app links to it.
 * On a phone the steps stack, and the QR code is left out.
 */
export default function AboutPage() {
  return (
    <main data-about className="mx-auto min-h-[100dvh] max-w-[840px] bg-page px-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-8 font-serif text-ink md:px-[60px] md:pt-14">
      <header className="flex items-center gap-4 md:gap-9">
        <img src="/about/window.webp" alt="" width={480} height={480} className="h-auto w-[30%] max-w-[192px] rounded-full drop-shadow-lg" />
        <div className="min-w-0 flex-1">
          <h1 className="m-0 text-[clamp(2rem,10vw,68px)] font-normal leading-none">Catechesis</h1>
          <p className="mb-0 mt-3 text-balance text-lg leading-snug md:mt-6 md:text-[30px]">{SLOGAN}</p>
        </div>
      </header>

      <p className="my-8 text-base leading-relaxed md:text-xl md:leading-relaxed">{CATECHISM}</p>

      <ol className="m-0 grid list-none gap-8 p-0 md:grid-cols-3 md:gap-9">
        {STEPS.map(({ img, alt, text }, i) => (
          <li key={img} className="flex items-center gap-5 md:flex-col md:gap-4">
            <img src={`/about/${img}.webp`} alt={alt} width={540} height={1094} className="box-border h-auto w-[45%] rounded-[28px] border-8 border-solid border-[#1c1c1c] shadow-xl md:w-full" />
            <p className="m-0 flex-1 text-lg leading-snug md:text-center">{i + 1}. {text}</p>
          </li>
        ))}
      </ol>

      <footer className="mt-10 flex items-center gap-10">
        {/* For someone reading on a computer, who will want it on their phone. */}
        <img src="/about/qr.svg" alt="QR code for catechesis.co.uk" className="hidden w-[240px] md:block" />
        <div>
          <ul className="m-0 list-none p-0 text-lg leading-relaxed md:text-2xl md:leading-relaxed">{FACTS.map((f) => <li key={f}>{f}</li>)}</ul>
          <a href="/" className="mt-5 inline-block text-[32px] leading-tight text-accent no-underline hover:underline md:text-[44px]">catechesis.co.uk</a>
        </div>
      </footer>
    </main>
  );
}
