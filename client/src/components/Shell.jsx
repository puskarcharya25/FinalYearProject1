import { ChartColumn, Inbox, LayoutDashboard, LogOut, Ticket, Users } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../lib/auth.jsx';
import Logo from './Logo.jsx';

const LATER = [[Inbox, 'Inbox'], [Users, 'Contacts'], [Ticket, 'Tickets'], [ChartColumn, 'Analytics']];

export function Avatar({ name, url }) {
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    return <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="size-9 shrink-0 rounded-full" />;
  }
  const initials = name.split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
  return <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-violet-soft text-sm font-semibold text-violet-deep">{initials}</span>;
}

export default function Shell({ children }) {
  const { user, workspace, logout } = useAuth();
  const [error, setError] = useState('');
  const onLogout = () => logout().catch((err) => setError(err.message));

  const logoutButton = (
    <button onClick={onLogout} className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-violet-soft hover:text-ink" aria-label="Log out" title="Log out">
      <LogOut size={18} />
    </button>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col bg-mist p-4 lg:flex">
        <Logo className="px-2 py-2" />
        <nav aria-label="Main" className="mt-6 space-y-1">
          <a href="/" aria-current="page" className="flex h-10 items-center gap-3 rounded-lg bg-violet px-3 font-medium text-white">
            <LayoutDashboard size={18} />Dashboard
          </a>
          {LATER.map(([Icon, label]) => (
            <p key={label} className="flex h-10 items-center gap-3 px-3 text-muted">
              <Icon size={18} />{label}<span className="ml-auto text-sm">Soon</span>
            </p>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-3 border-t border-line pt-4">
          <Avatar name={user.name} url={user.avatarUrl} />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-medium">{user.name}</p>
            <p className="truncate text-sm text-muted" title={user.email}>{user.email}</p>
          </div>
          {logoutButton}
        </div>
      </aside>

      <header className="flex items-center justify-between border-b border-line px-4 py-2 lg:hidden">
        <Logo />{logoutButton}
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
        {error && <p role="alert" className="mb-4 text-danger">{error}</p>}
        <p className="text-muted">{workspace.name}</p>
        {children}
      </main>
    </div>
  );
}
