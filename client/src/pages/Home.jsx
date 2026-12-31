import { BookOpen, ChevronRight, MessageCircle, Plug, ShoppingBag, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';

// Set "done" from real data once each step is built.
const STEPS = [
  { icon: Plug, title: 'Connect a channel', text: 'Bring in messages from WhatsApp, Instagram or Messenger. One is enough to start.', action: 'Connect', to: '/channels' },
  { icon: BookOpen, title: 'Tell Optimus about your business', text: 'Add your opening hours, delivery areas and common questions.', action: 'Add details', to: '/knowledge' },
  { icon: Sparkles, title: 'Turn on automatic replies', text: 'Optimus answers the easy questions and passes the rest to you.', action: 'Turn on', to: '/assistant' },
  { icon: ShoppingBag, title: 'Link your online shop', text: 'Check stock and orders without leaving the chat.', action: 'Link shop', to: '/shop', optional: true },
];

export default function Home() {
  const { user } = useAuth();
  const required = STEPS.filter((s) => !s.optional);
  const done = required.filter((s) => s.done).length;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="pt-4 pb-8 text-center sm:pt-8">
        <img src="/favicon.svg" alt="" className="mx-auto size-20" />
        <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
          Namaste {user.name.split(' ')[0]}, let’s get you set up
        </h1>
        <p className="mt-2 text-lg text-muted">Three small steps, then your customers are all in one place.</p>
      </div>

      <section aria-labelledby="setup-title" className="overflow-hidden rounded-3xl border border-line bg-white">
        <div className="px-5 pt-6 pb-5 sm:px-7">
          <div className="flex items-baseline justify-between">
            <h2 id="setup-title" className="text-lg font-bold">Getting started</h2>
            <p className="text-muted">{done} of {required.length} done</p>
          </div>
          <div className="mt-3 h-2 rounded-full bg-brand-soft" aria-hidden="true">
            <div className="h-full rounded-full bg-brand" style={{ width: `${(done / required.length) * 100}%` }} />
          </div>
        </div>
        <ul>
          {STEPS.map(({ icon: Icon, title, text, action, to, optional }) => (
            <li key={to} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line px-5 py-5 sm:flex-nowrap sm:px-7">
              <span className={`grid size-11 shrink-0 place-items-center rounded-full ${optional ? 'bg-peach-soft' : 'bg-brand-soft text-brand-deep'}`}>
                <Icon size={21} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 basis-52">
                <h3 className="font-bold">{title}{optional && <span className="ml-2 text-sm font-normal text-muted">Optional</span>}</h3>
                <p className="leading-snug text-muted">{text}</p>
              </div>
              <Link to={to} className="ml-15 shrink-0 rounded-full border border-brand px-5 py-2 font-bold text-brand-deep hover:bg-brand-soft sm:ml-0">{action}</Link>
            </li>
          ))}
        </ul>
      </section>

      <Link to="/inbox" className="mt-4 flex items-center gap-4 rounded-3xl bg-brand px-5 py-5 text-white hover:bg-brand-deep sm:px-7">
        <MessageCircle size={24} aria-hidden="true" />
        <span className="flex-1">
          <span className="block font-bold">Go to your conversations</span>
          <span className="block">See who is waiting for a reply.</span>
        </span>
        <ChevronRight size={22} aria-hidden="true" />
      </Link>
    </div>
  );
}
