import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import MessagesChart from '../components/MessagesChart.jsx';
import { Avatar } from '../components/Shell.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

const CHANNEL_NAMES = { whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger' };
const PRIORITY = {
  high: ['High', 'bg-danger-soft text-danger'],
  normal: ['Normal', 'bg-brand-soft text-brand-deep'],
  low: ['Low', 'bg-mist text-muted'],
};

function timeAgo(iso) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} hr ago`;
  const days = Math.floor(minutes / 1440);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

function duration(minutes) {
  if (minutes === null) return '–';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}

function Stat({ label, value, note }) {
  return (
    <div className="px-5 py-4">
      <dt className="text-muted">{label}</dt>
      <dd>
        <span className="block text-2xl leading-tight font-bold">{value}</span>
        <span className="text-sm text-muted">{note}</span>
      </dd>
    </div>
  );
}

function OpenByChannel({ channels }) {
  const max = Math.max(1, ...channels.map((c) => c.count));
  return (
    <section>
      <h2 className="text-lg font-semibold">Open by channel</h2>
      <ul className="mt-4 space-y-4">
        {channels.map((c) => (
          <li key={c.channel}>
            <div className="flex justify-between"><span>{CHANNEL_NAMES[c.channel]}</span><span className="font-semibold">{c.count}</span></div>
            <div className="mt-1 h-2.5 rounded-r bg-mist" aria-hidden="true">
              <div className="h-full rounded-r bg-brand" style={{ width: `${(c.count / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Conversations({ items }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">Recent conversations</h2>
      <ul className="mt-2 divide-y divide-line">
        {items.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-3">
            <Avatar name={c.name} />
            <div className="min-w-0 flex-1 leading-snug">
              <p className="truncate"><span className="font-semibold">{c.name}</span> <span className="text-sm text-muted">on {CHANNEL_NAMES[c.channel]}</span></p>
              <p className="truncate text-muted">{c.lastDirection === 'out' && 'You: '}{c.lastMessage}</p>
            </div>
            <div className="shrink-0 text-right text-sm leading-snug">
              <p className="text-muted">{timeAgo(c.lastMessageAt)}</p>
              <p className={c.status === 'open' && !c.assignee ? 'font-medium text-danger' : 'text-muted'}>
                {c.status === 'resolved' ? 'Resolved' : c.assignee ? c.assignee.split(' ')[0] : 'Unassigned'}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tickets({ tickets }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">Open tickets{tickets.total > 0 && ` (${tickets.total})`}</h2>
      {tickets.total === 0 ? <p className="mt-3 text-muted">No open tickets.</p> : (
        <ul className="mt-2 divide-y divide-line">
          {tickets.items.map((t) => {
            const [label, look] = PRIORITY[t.priority];
            return (
              <li key={t.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1 leading-snug">
                  <p className="font-medium">{t.title}</p>
                  <p className="text-sm text-muted">{t.contact && `${t.contact}, `}{timeAgo(t.createdAt)}</p>
                </div>
                <span className={`rounded px-2 text-sm font-medium ${look}`}>{label}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function Analytics() {
  const { workspace, refresh } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api('/dashboard'));
      setError('');
    } catch (err) {
      if (err.status === 401) refresh(); // the session ended: back to the login page
      else setError(err.message);
    }
  }, [refresh]);

  useEffect(() => {
    load();
    const socket = io();
    socket.on('dashboard:changed', load);
    socket.io.on('reconnect', load); // catch up on anything missed
    return () => socket.close();
  }, [load]);

  const changeSample = async (method) => {
    setBusy(true);
    try {
      await api('/dashboard/sample', { method });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const isOwner = workspace.role === 'owner';
  const stats = data?.stats;

  return (
    <div className="mx-auto w-full max-w-6xl">
      <p className="text-sm font-semibold text-muted">{workspace.name}</p>
      <h1 className="text-2xl font-extrabold tracking-tight">Analytics</h1>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-4 py-3 text-danger">
          {error} <button onClick={load} className="font-semibold underline">Try again</button>
        </p>
      )}
      {!data && !error && <p role="status" className="mt-8 text-muted">Loading your numbers…</p>}

      {data?.isEmpty && (
        <section className="mt-8 max-w-xl rounded-2xl bg-mist px-7 py-7">
          <h2 className="text-lg font-semibold">No conversations yet</h2>
          <p className="mt-1 text-muted">
            Messages will show up here once a WhatsApp, Instagram or Messenger account is connected. That part is still being built.
          </p>
          {isOwner && (
            <button onClick={() => changeSample('POST')} disabled={busy} className="mt-5 h-11 rounded-lg bg-brand px-5 font-semibold text-white hover:bg-brand-deep disabled:opacity-60">
              {busy ? 'Adding sample data…' : 'Add sample data'}
            </button>
          )}
        </section>
      )}

      {data && !data.isEmpty && (
        <>
          {data.hasSample && (
            <p className="mt-4 rounded-lg bg-rose-soft px-4 py-2.5">
              This page includes sample data, not real customers.{' '}
              {isOwner && <button onClick={() => changeSample('DELETE')} disabled={busy} className="font-semibold underline underline-offset-4">Remove sample data</button>}
            </p>
          )}
          <dl className="mt-6 grid grid-cols-2 rounded-xl bg-mist lg:grid-cols-4">
            <Stat label="Open" value={stats.open} note="conversations" />
            <Stat label="Waiting" value={stats.waiting} note="for your reply" />
            <Stat label="Unassigned" value={stats.unassigned} note="need an owner" />
            <Stat label="First reply" value={duration(stats.firstReplyMinutes)} note="average, last 7 days" />
          </dl>
          <div className="mt-9 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <MessagesChart days={data.days} />
            <OpenByChannel channels={data.channels} />
            <Conversations items={data.recent} />
            <Tickets tickets={data.tickets} />
          </div>
        </>
      )}
    </div>
  );
}
