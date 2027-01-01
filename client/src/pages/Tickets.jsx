import { Plus } from 'lucide-react';
import { useState } from 'react';
import TicketForm from '../components/TicketForm.jsx';
import { Button, Empty, LoadState, Page, Panel, Priority, SearchBox, Tag } from '../components/ui.jsx';
import { formatDay, timeAgo } from '../lib/format.js';
import { useDebounced, useList } from '../lib/useResource.js';

const STATUSES = [['open', 'Open'], ['closed', 'Closed'], ['', 'All']];

export default function Tickets() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('open');
  const [priority, setPriority] = useState('');
  const [editing, setEditing] = useState(null); // a ticket, or "new"
  const settled = useDebounced(search);
  const { items, hasMore, loadMore, error, reload } = useList('/tickets', { search: settled, status, priority });
  const close = () => setEditing(null);

  return (
    <Page title="Tickets" text="Requests that need more than a quick reply." action={<Button onClick={() => setEditing('new')}><Plus size={17} />Add ticket</Button>}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Status" className="flex rounded-full border border-line bg-white p-1">
          {STATUSES.map(([value, label]) => (
            <button key={label} onClick={() => setStatus(value)} aria-pressed={status === value}
              className={`rounded-full px-4 py-1 font-semibold ${status === value ? 'bg-brand-soft text-brand-deep' : 'text-muted hover:text-ink'}`}>{label}</button>
          ))}
        </div>
        <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="h-10 rounded-full border border-field bg-white px-4">
          <option value="">Any priority</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option>
        </select>
        <div className="w-full sm:ml-auto sm:w-auto"><SearchBox label="Search title or contact" value={search} onChange={setSearch} /></div>
      </div>

      <LoadState error={error} loading={!items} onRetry={reload} />
      {items?.length === 0 && (settled || priority || status !== 'open'
        ? <p className="text-muted">No tickets match these filters.</p>
        : <Empty title="No open tickets" text="Add one for anything you need to follow up. Optimus also opens a ticket when a customer complains." />)}
      {items?.length > 0 && (
        <Panel>
          <ul className="divide-y divide-line">
            {items.map((t) => (
              <li key={t.id}>
                <button onClick={() => setEditing(t)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl px-5 py-3 text-left hover:bg-mist">
                  <span className="min-w-0 flex-1 basis-52 leading-snug">
                    <span className="block truncate font-bold">{t.title}</span>
                    <span className="block truncate text-muted">
                      {[t.contact, t.assignee ? `assigned to ${t.assignee}` : 'nobody assigned', `added ${timeAgo(t.createdAt)}`].filter(Boolean).join(', ')}
                    </span>
                  </span>
                  {t.dueOn && <span className={`text-sm ${t.overdue ? 'font-semibold text-danger' : 'text-muted'}`}>{t.overdue ? 'Overdue since' : 'Due'} {formatDay(t.dueOn)}</span>}
                  {t.status === 'closed' && <Tag>Closed</Tag>}
                  <Priority value={t.priority} />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {hasMore && <Button look="outline" onClick={loadMore} className="mt-4">Show more</Button>}
      {editing && <TicketForm ticket={editing === 'new' ? null : editing} onClose={close} onSaved={() => { close(); reload(); }} />}
    </Page>
  );
}
