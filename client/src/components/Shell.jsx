import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { SECTIONS } from '../lib/sections.js';
import Logo from './Logo.jsx';

export function Avatar({ name, url }) {
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    return <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="size-10 shrink-0 rounded-full" />;
  }
  const initials = name.split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
  return <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-deep">{initials}</span>;
}

function NavItem({ section }) {
  const { path, label, icon: Icon } = section;
  return (
    <NavLink to={path} end className={({ isActive }) =>
      `flex flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-xs font-semibold ${isActive ? 'bg-brand-soft text-brand-deep' : 'text-muted hover:bg-mist hover:text-ink'}`}>
      <Icon size={21} strokeWidth={1.9} aria-hidden="true" />{label}
    </NavLink>
  );
}

export default function Shell() {
  const { user, workspace, logout } = useAuth();
  const [error, setError] = useState('');
  const onLogout = () => logout().catch((err) => setError(err.message));

  const logoutButton = (
    <button onClick={onLogout} className="grid size-10 place-items-center rounded-xl text-muted hover:bg-mist hover:text-ink" aria-label="Log out" title="Log out">
      <LogOut size={19} />
    </button>
  );

  return (
    <div className="bg-wash min-h-dvh lg:pl-24">
      <aside className="fixed inset-y-0 left-0 hidden w-24 flex-col items-center overflow-y-auto border-r border-line bg-white px-2 py-4 lg:flex">
        <img src="/favicon.svg" alt="Optimus" className="size-11" />
        <nav aria-label="Main" className="mt-5 w-full space-y-1">
          {SECTIONS.filter((s) => s.nav).map((s) => <NavItem key={s.path} section={s} />)}
        </nav>
        <div className="mt-auto flex flex-col items-center gap-1 pt-4">
          {logoutButton}
          <span title={`${user.name}, ${user.email}`}><Avatar name={user.name} url={user.avatarUrl} /></span>
        </div>
      </aside>

      <header className="flex items-center justify-between border-b border-line bg-white px-4 py-2 lg:hidden">
        <Logo />{logoutButton}
      </header>

      <main className="px-4 pt-6 pb-28 sm:px-8 sm:pt-8 lg:pb-12">
        {error && <p role="alert" className="mb-4 text-danger">{error}</p>}
        <p className="text-sm font-semibold text-muted">{workspace.name}</p>
        <Outlet />
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 grid grid-cols-5 border-t border-line bg-white p-1 lg:hidden">
        {SECTIONS.filter((s) => s.mobile).map((s) => <NavItem key={s.path} section={s} />)}
      </nav>
    </div>
  );
}
