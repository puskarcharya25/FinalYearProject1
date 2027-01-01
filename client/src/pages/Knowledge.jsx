import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Field, Notice, SubmitButton, TextArea, useSubmit } from '../components/form.jsx';
import { Button, DeleteButton, LoadState, Modal, Page, Panel } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useResource } from '../lib/useResource.js';

const DETAILS = [
  ['hours', 'Opening hours', 'We are open Sunday to Friday, 10 am to 7 pm.'],
  ['address', 'Address', 'Our shop is in Lazimpat, opposite the post office.'],
  ['delivery', 'Delivery', 'We deliver all over Nepal in 2 to 4 days. Inside the valley it costs Rs 100.'],
  ['payment', 'Payment', 'You can pay with eSewa, Khalti or cash on delivery.'],
];
const IDEAS = ['Can I return or exchange an item?', 'Do you have gift wrapping?', 'Do you give a discount on large orders?', 'How do I choose my size?'];

function Details({ profile }) {
  const [saved, setSaved] = useState(false);
  const { busy, error, fields, onSubmit } = useSubmit(async (body) => {
    setSaved(false);
    await api('/knowledge/profile', { method: 'PUT', body });
    setSaved(true);
  });
  return (
    <Panel className="px-5 py-5 sm:px-6">
      <h2 className="text-lg font-bold">Business details</h2>
      <p className="mb-4 text-muted">Write these as you would say them to a customer. Optimus sends them word for word.</p>
      {error && <Notice>{error}</Notice>}
      <form onSubmit={onSubmit} onChange={() => setSaved(false)} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          {DETAILS.map(([name, label, example]) => (
            <TextArea key={name} name={name} label={label} placeholder={example} defaultValue={profile[name] ?? ''} error={fields[name]} />
          ))}
        </div>
        <div className="mt-4 flex items-center gap-4">
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save details'}</Button>
          <span role="status" className="text-muted">{saved && 'Details saved.'}</span>
        </div>
      </form>
    </Panel>
  );
}

function FaqForm({ faq, onClose, onSaved }) {
  const { busy, error, fields, onSubmit } = useSubmit(async (body) => {
    await api(faq.id ? `/knowledge/faqs/${faq.id}` : '/knowledge/faqs', { method: faq.id ? 'PUT' : 'POST', body });
    onSaved();
  });
  return (
    <Modal title={faq.id ? 'Edit question' : 'Add question'} onClose={onClose}>
      {error && <Notice>{error}</Notice>}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Question" name="question" defaultValue={faq.question} error={fields.question} hint="Use words your customers use." />
        <TextArea label="Answer" name="answer" rows={4} defaultValue={faq.answer} error={fields.answer} />
        <SubmitButton busy={busy} busyLabel="Saving…">{faq.id ? 'Save changes' : 'Add question'}</SubmitButton>
        {faq.id && <DeleteButton label="Delete question" warning="Optimus will stop using this answer. It can’t be undone."
          onDelete={async () => { await api(`/knowledge/faqs/${faq.id}`, { method: 'DELETE' }); onSaved(); }} />}
      </form>
    </Modal>
  );
}

export default function Knowledge() {
  const { data, error, reload } = useResource('/knowledge');
  const [editing, setEditing] = useState(null);
  const ideas = IDEAS.filter((q) => !data?.faqs.some((f) => f.question === q));

  return (
    <Page narrow title="Knowledge" text="What Optimus can tell your customers. It only answers from what you write here and from your shop.">
      <LoadState error={error} loading={!data} onRetry={reload} />
      {data && (
        <div className="space-y-5">
          <Details profile={data.profile} />
          <Panel className="px-5 py-5 sm:px-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-bold">Questions and answers</h2>
              <Button onClick={() => setEditing({})}><Plus size={17} />Add question</Button>
            </div>
            {data.faqs.length > 0 && (
              <ul className="mt-3 divide-y divide-line">
                {data.faqs.map((f) => (
                  <li key={f.id} className="flex items-start gap-4 py-3">
                    <div className="min-w-0 flex-1 break-words"><p className="font-bold">{f.question}</p><p className="whitespace-pre-wrap text-muted">{f.answer}</p></div>
                    <button onClick={() => setEditing(f)} aria-label={`Edit: ${f.question}`} className="rounded font-semibold text-brand-deep underline-offset-4 hover:underline">Edit</button>
                  </li>
                ))}
              </ul>
            )}
            {ideas.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-muted">Customers often ask:</p>
                <div className="flex flex-wrap gap-2">
                  {ideas.map((q) => <button key={q} onClick={() => setEditing({ question: q })} className="rounded-full bg-mist px-4 py-1.5 text-left hover:bg-brand-soft">{q}</button>)}
                </div>
              </div>
            )}
          </Panel>
        </div>
      )}
      {editing && <FaqForm faq={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </Page>
  );
}
