import { api } from '../lib/api.js';
import { Field, Notice, SubmitButton, TextArea, useSubmit } from './form.jsx';
import { Modal } from './ui.jsx';

export default function ContactForm({ contact, onClose, onSaved }) {
  const { busy, error, fields, onSubmit } = useSubmit(async (body) => {
    const saved = await api(contact ? `/contacts/${contact.id}` : '/contacts', { method: contact ? 'PUT' : 'POST', body });
    onSaved(saved);
  });
  return (
    <Modal title={contact ? 'Edit contact' : 'Add contact'} onClose={onClose}>
      {error && <Notice>{error}</Notice>}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Name" name="name" defaultValue={contact?.name} error={fields.name} />
        <Field label="Phone" name="phone" type="tel" defaultValue={contact?.phone ?? ''} placeholder="98XXXXXXXX" error={fields.phone}
          hint="WhatsApp messages from this number are added to this contact." />
        <Field label="Email" name="email" type="email" defaultValue={contact?.email ?? ''} error={fields.email} />
        <TextArea label="Notes" name="notes" defaultValue={contact?.notes ?? ''} error={fields.notes} />
        <SubmitButton busy={busy} busyLabel="Saving…">{contact ? 'Save changes' : 'Add contact'}</SubmitButton>
      </form>
    </Modal>
  );
}
