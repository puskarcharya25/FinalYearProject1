import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ContactForm from '../components/ContactForm.jsx';
import { Avatar } from '../components/Shell.jsx';
import { Button, Empty, LoadState, Page, Panel, SearchBox, Tag } from '../components/ui.jsx';
import { CHANNEL_NAMES, timeAgo } from '../lib/format.js';
import { useDebounced, useList } from '../lib/useResource.js';

export default function Contacts() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const settled = useDebounced(search);
  const { items, hasMore, loadMore, error, reload } = useList('/contacts', { search: settled });
  const addButton = <Button onClick={() => setAdding(true)}><Plus size={17} />Add contact</Button>;
  const isNew = items?.length === 0 && !settled;

  return (
    <Page title="Contacts" text="Everyone who has messaged you, and anyone you add yourself." action={!isNew && addButton}>
      <LoadState error={error} loading={!items} onRetry={reload} />
      {isNew ? (
        <Empty title="No contacts yet" text="People are added when they message a connected channel. You can also add them yourself.">{addButton}</Empty>
      ) : items && (
        <>
          <div className="mb-4"><SearchBox label="Search name, phone or email" value={search} onChange={setSearch} /></div>
          {items.length === 0 ? <p className="text-muted">Nobody matches “{settled}”.</p> : (
            <Panel>
              <ul className="divide-y divide-line">
                {items.map((c) => (
                  <li key={c.id}>
                    <Link to={`/contacts/${c.id}`} className="flex items-center gap-4 rounded-2xl px-5 py-3 hover:bg-mist">
                      <Avatar name={c.name} />
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="block truncate font-bold">{c.name}</span>
                        <span className="block truncate text-muted">{[c.phone, c.email].filter(Boolean).join(', ') || 'No phone or email'}</span>
                      </span>
                      <span className="hidden gap-2 sm:flex">
                        {c.isSample && <Tag>Sample</Tag>}
                        {c.channels?.map((ch) => <Tag key={ch} tone="brand">{CHANNEL_NAMES[ch]}</Tag>)}
                      </span>
                      <span className="w-24 shrink-0 text-right text-sm text-muted">{c.lastMessageAt && timeAgo(c.lastMessageAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {hasMore && <Button look="outline" onClick={loadMore} className="mt-4">Show more</Button>}
        </>
      )}
      {adding && <ContactForm onClose={() => setAdding(false)} onSaved={({ id }) => navigate(`/contacts/${id}`)} />}
    </Page>
  );
}
