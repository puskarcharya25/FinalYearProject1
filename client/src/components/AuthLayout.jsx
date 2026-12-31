import Logo from './Logo.jsx';

const CHATS = [
  { from: 'Aarati', channel: 'WhatsApp', text: 'Namaste, yo kurta M size ma cha?', at: 'mr-auto' },
  { from: 'Bibek', channel: 'Instagram', text: 'Do you deliver to Pokhara?', at: 'ml-10 mr-auto' },
  { from: 'Sunita', channel: 'Messenger', text: 'What time do you close today?', at: 'ml-20 mr-auto' },
];

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1 text-muted">{subtitle}</p>
          <div className="mt-7">{children}</div>
        </div>
      </main>

      <aside className="hidden flex-col justify-center overflow-hidden bg-ink px-14 text-white lg:flex xl:px-20">
        <div className="mx-auto w-full max-w-lg">
          <p className="text-4xl leading-tight font-semibold tracking-tight text-balance">
            Three apps full of customers. One place to answer them.
          </p>
          <div className="mt-12 flex flex-col gap-3" aria-hidden="true">
            {CHATS.map((c) => (
              <div key={c.from} className={`w-fit max-w-xs rounded-2xl rounded-bl-sm bg-white px-4 py-3 text-ink ${c.at}`}>
                <p className="text-sm text-muted">{c.from} on {c.channel}</p>
                <p className="text-lg leading-snug">{c.text}</p>
              </div>
            ))}
            <div className="mt-3 ml-auto w-fit max-w-xs rounded-2xl rounded-br-sm bg-marigold px-4 py-3 text-ink">
              <p className="text-sm">Your team</p>
              <p className="text-lg leading-snug">Yes, we have it in M. Shall I pack one for you?</p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
