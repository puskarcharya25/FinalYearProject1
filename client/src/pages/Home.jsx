import { BookOpen, Check, ChevronRight, MessageCircle, Plug, ShoppingBag, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadState } from '../components/ui.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useResource } from '../lib/useResource.js';

// "id" matches the finished steps that the API reports.
const STEPS = [
  { id: 'channels', icon: Plug, title: 'Connect a channel', text: 'Bring in messages from WhatsApp, Instagram or Messenger. One is enough to start.', action: 'Connect', to: '/channels' },
  { id: 'knowledge', icon: BookOpen, title: 'Tell Optimus about your business', text: 'Add your opening hours, delivery areas and common questions.', action: 'Add details', to: '/knowledge' },
  { id: 'assistant', icon: Sparkles, title: 'Turn on automatic replies', text: 'Optimus answers the easy questions and passes the rest to you.', action: 'Turn on', to: '/assistant' },
  { id: 'shop', icon: ShoppingBag, title: 'Add your products', text: 'Optimus can then answer questions about price and stock.', action: 'Add products', to: '/shop', optional: true },
];

export default function Home() {
  const { user, workspace } = useAuth();
  const { data: finished, error, reload } = useResource('/setup');
  const required = STEPS.filter((s) => !s.optional);
  const done = required.filter((s) => finished?.[s.id]).length;
  const allDone = done === required.length;

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-sm font-semibold text-muted">{workspace.name}</p>
      <h1 className="text-2xl font-extrabold tracking-tight">Namaste {user.name.split(' ')[0]}, {allDone ? 'you’re all set' : 'let’s get you set up'}</h1>
      <p className="mt-0.5 mb-6 text-muted">{allDone ? 'Optimus is ready for your customers.' : 'Three small steps, then your customers are all in one place.'}</p>
      <LoadState error={error} onRetry={reload} />

      <section aria-labelledby="setup-title" className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="px-5 pt-5 pb-4 sm:px-6">
          <div className="flex items-baseline justify-between">
            <h2 id="setup-title" className="font-bold">Getting started</h2>
            <p className="text-muted">{done} of {required.length} done</p>
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-brand-soft" aria-hidden="true">
            <div className="h-full rounded-full bg-brand" style={{ width: `${(done / required.length) * 100}%` }} />
          </div>
        </div>
        <ul>
          {STEPS.map(({ id, icon: Icon, title, text, action, to, optional }) => (
            <li key={to} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line px-5 py-4 sm:flex-nowrap sm:px-6">
              <span className={`grid size-10 shrink-0 place-items-center rounded-full ${optional ? 'bg-rose-soft' : 'bg-brand-soft text-brand-deep'}`}>
                {finished?.[id] ? <Check size={18} aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />}
              </span>
              <div className="min-w-0 flex-1 basis-52">
                <h3 className="font-bold">{title}{finished?.[id] ? <span className="ml-2 text-sm font-normal text-muted">Done</span> : optional && <span className="ml-2 text-sm font-normal text-muted">Optional</span>}</h3>
                <p className="leading-snug text-muted">{text}</p>
              </div>
              <Link to={to} className="ml-14 shrink-0 rounded-full border border-brand px-4 py-1.5 font-bold text-brand-deep hover:bg-brand-soft sm:ml-0">{finished?.[id] ? 'Change' : action}</Link>
            </li>
          ))}
        </ul>
      </section>

      <Link to="/inbox" className="mt-4 flex items-center gap-4 rounded-2xl bg-brand px-5 py-4 text-white hover:bg-brand-deep sm:px-6">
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
