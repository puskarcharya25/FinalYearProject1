import { useState } from 'react';
import { Field, Notice, SubmitButton, useSubmit } from '../components/form.jsx';
import { Button, DeleteButton, LoadState, Modal, Page, Panel, Switch } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { CHANNEL_NAMES } from '../lib/format.js';
import { useResource } from '../lib/useResource.js';

const TYPES = {
  whatsapp: { text: 'Messages to your WhatsApp Business number.', where: 'In your Meta app, open WhatsApp and then API Setup. All three values are there.' },
  instagram: { text: 'Direct messages to your professional account.', where: 'In your Meta app, open Instagram and then API setup with Instagram login, and generate a token for your account.' },
  messenger: { text: 'Messages to your Facebook Page.', where: 'In your Meta app, open Messenger and then API settings, and generate a token for your Page.' },
};

function ConnectForm({ type, onClose, onSaved }) {
  const { busy, error, fields, onSubmit } = useSubmit(async (body) => {
    await api('/channels', { method: 'POST', body: { type, ...body } });
    onSaved();
  });
  return (
    <Modal title={`Connect ${CHANNEL_NAMES[type]}`} onClose={onClose}>
      <p className="mb-4 text-muted">{TYPES[type].where}</p>
      {error && <Notice>{error}</Notice>}
      <form onSubmit={onSubmit} className="space-y-4" noValidate autoComplete="off">
        {type === 'whatsapp' && (
          <>
            <Field label="Phone number ID" name="phoneNumberId" inputMode="numeric" error={fields.phoneNumberId} hint="This is an ID from Meta, not your phone number." />
            <Field label="WhatsApp Business Account ID" name="businessAccountId" inputMode="numeric" error={fields.businessAccountId} />
          </>
        )}
        <Field label="Access token" name="token" type="password" autoComplete="off" error={fields.token} hint="Saved encrypted. Nobody can read it here again." />
        <SubmitButton busy={busy} busyLabel="Checking with Meta…">Connect {CHANNEL_NAMES[type]}</SubmitButton>
      </form>
    </Modal>
  );
}

function CopyRow({ label, value }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* select it by hand */ }
  };
  return (
    <div>
      <dt className="font-medium">{label}</dt>
      <dd className="mt-1 flex items-center gap-3 rounded-xl bg-mist px-3 py-2">
        <code className="min-w-0 flex-1 text-sm break-all">{value}</code>
        <button onClick={copy} className="rounded font-semibold text-brand-deep underline-offset-4 hover:underline">{copied ? 'Copied' : 'Copy'}</button>
      </dd>
    </div>
  );
}

export default function Channels() {
  const { workspace } = useAuth();
  const { data, error, reload } = useResource('/channels');
  const [connecting, setConnecting] = useState(null);
  const [changeError, setChangeError] = useState('');
  const isOwner = workspace.role === 'owner';
  const setAutoReply = async (id, autoReply) => {
    try { setChangeError(''); await api(`/channels/${id}`, { method: 'PATCH', body: { autoReply } }); await reload(); } catch (err) { setChangeError(err.message); }
  };
  const missing = data?.webhook && [!data.webhook.ready && 'META_APP_SECRET', !data.webhook.url && 'PUBLIC_URL'].filter(Boolean);

  return (
    <Page narrow title="Channels" text="Connect the apps your customers use to message you.">
      <LoadState error={error || changeError} loading={!data} onRetry={reload} />
      {data && (
        <div className="space-y-5">
          {Object.entries(TYPES).map(([type, { text }]) => {
            const accounts = data.items.filter((c) => c.type === type);
            return (
              <Panel key={type} className="px-5 py-5 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="text-lg font-bold">{CHANNEL_NAMES[type]}</h2><p className="text-muted">{text}</p></div>
                  {isOwner && <Button look="outline" onClick={() => setConnecting(type)} aria-label={`Connect ${CHANNEL_NAMES[type]}`}>{accounts.length ? 'Connect another' : 'Connect'}</Button>}
                </div>
                {accounts.map((c) => (
                  <div key={c.id} className="mt-4 border-t border-line pt-4">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1"><p className="truncate font-bold">{c.name}</p><p className="text-sm text-muted">Automatic replies {c.autoReply ? 'on' : 'off'} for this account</p></div>
                      <Switch label={`Automatic replies for ${c.name}`} checked={c.autoReply} disabled={!isOwner} onChange={(v) => setAutoReply(c.id, v)} />
                    </div>
                    {c.lastError && <p className="mt-3 rounded-xl bg-danger-soft px-4 py-3 text-danger">The last automatic reply failed: {c.lastError}</p>}
                    {isOwner && <div className="mt-3"><DeleteButton label="Disconnect" warning="New messages will stop arriving. Past conversations stay in Optimus."
                      onDelete={async () => { await api(`/channels/${c.id}`, { method: 'DELETE' }); await reload(); }} /></div>}
                  </div>
                ))}
              </Panel>
            );
          })}
          {data.webhook && (
            <Panel className="px-5 py-5 sm:px-6">
              <h2 className="text-lg font-bold">Receiving messages</h2>
              <p className="mb-4 text-muted">Add these two values under Webhooks in your Meta app, and turn on the “messages” field.</p>
              {missing.length > 0 && <Notice>Messages can’t arrive yet. Set {missing.join(' and ')} in server/.env, then restart the server.</Notice>}
              <dl className="space-y-3">
                {data.webhook.url && <CopyRow label="Callback URL" value={data.webhook.url} />}
                <CopyRow label="Verify token" value={data.webhook.verifyToken} />
              </dl>
            </Panel>
          )}
        </div>
      )}
      {connecting && <ConnectForm type={connecting} onClose={() => setConnecting(null)} onSaved={() => { setConnecting(null); reload(); }} />}
    </Page>
  );
}
