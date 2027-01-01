import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ContactForm from '../components/ContactForm.jsx';
import TicketForm from '../components/TicketForm.jsx';
import { Button, DeleteButton, LoadState, Page, Panel, Priority, Tag } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { CHANNEL_NAMES, timeAgo } from '../lib/format.js';
import { useResource } from '../lib/useResource.js';

export default function Contact() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: contact, error, reload } = useResource(`/contacts/${id}`);
  const [open, setOpen] = useState(null);
  const saved = () => { setOpen(null); reload(); };

  if (!contact) {
    return (
      <Page title="Contact">
        <LoadState error={error} loading />
        <Link to="/contacts" className="font-semibold text-brand-deep underline">Back to contacts</Link>
      </Page>
    );
  }
  return (
    <Page title={contact.name} action={<Button look="outline" onClick={() => setOpen('edit')}>Edit contact</Button>}>
      <LoadState error={error} onRetry={reload} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Panel className="self-start px-5 py-5">
          <h2 className="font-bold">Details</h2>
          <dl className="mt-3 space-y-3">
            {[['Phone', contact.phone], ['Email', contact.email], ['Notes', contact.notes]].map(([label, value]) => (
              <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="break-words whitespace-pre-wrap">{value || 'Not added'}</dd></div>
            ))}
          </dl>
          <div className="mt-5 border-t border-line pt-4">
            <DeleteButton label="Delete contact" warning="This also deletes their conversations and tickets. It can’t be undone."
              onDelete={async () => { await api(`/contacts/${id}`, { method: 'DELETE' }); navigate('/contacts'); }} />
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel className="px-5 py-5">
            <h2 className="font-bold">Conversations</h2>
            {contact.conversations.length === 0 ? <p className="mt-2 text-muted">No messages yet.</p> : (
              <ul className="mt-1 divide-y divide-line">
                {contact.conversations.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-3">
                    <Tag tone="brand">{CHANNEL_NAMES[c.channel]}</Tag>
                    <span className="min-w-0 flex-1 truncate">{c.lastMessage}</span>
                    <span className="shrink-0 text-sm text-muted">{timeAgo(c.lastMessageAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel className="px-5 py-5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Tickets</h2>
              <button onClick={() => setOpen('ticket')} className="rounded font-semibold text-brand-deep underline-offset-4 hover:underline">Add ticket</button>
            </div>
            {contact.tickets.length === 0 ? <p className="mt-2 text-muted">No tickets.</p> : (
              <ul className="mt-1 divide-y divide-line">
                {contact.tickets.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1 truncate">{t.title}</span>
                    {t.status === 'closed' ? <Tag>Closed</Tag> : <Priority value={t.priority} />}
                    <span className="shrink-0 text-sm text-muted">{timeAgo(t.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
      {open === 'edit' && <ContactForm contact={contact} onClose={() => setOpen(null)} onSaved={saved} />}
      {open === 'ticket' && <TicketForm contact={contact} onClose={() => setOpen(null)} onSaved={saved} />}
    </Page>
  );
}
