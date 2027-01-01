import { api } from '../lib/api.js';
import { useResource } from '../lib/useResource.js';
import ContactPicker from './ContactPicker.jsx';
import { Field, Notice, Select, SubmitButton, TextArea, useSubmit } from './form.jsx';
import { DeleteButton, Modal } from './ui.jsx';

export default function TicketForm({ ticket, contact, onClose, onSaved }) {
  const { data: members, error: loadError } = useResource('/tickets/members');
  const { busy, error, fields, onSubmit } = useSubmit(async (body) => {
    await api(ticket ? `/tickets/${ticket.id}` : '/tickets', { method: ticket ? 'PUT' : 'POST', body });
    onSaved();
  });
  const linked = contact ?? (ticket?.contactId ? { id: ticket.contactId, name: ticket.contact } : null);

  return (
    <Modal title={ticket ? 'Edit ticket' : 'Add ticket'} onClose={onClose}>
      {(error || loadError) && <Notice>{error || loadError}</Notice>}
      {members && (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Title" name="title" defaultValue={ticket?.title} error={fields.title} />
          <TextArea label="Details" name="details" defaultValue={ticket?.details ?? ''} error={fields.details} />
          <ContactPicker initial={linked} error={fields.contactId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Priority" name="priority" defaultValue={ticket?.priority ?? 'normal'} error={fields.priority}
              options={[['high', 'High'], ['normal', 'Normal'], ['low', 'Low']]} />
            <Select label="Status" name="status" defaultValue={ticket?.status ?? 'open'} error={fields.status}
              options={[['open', 'Open'], ['closed', 'Closed']]} />
            <Field label="Due date" name="dueOn" type="date" defaultValue={ticket?.dueOn ?? ''} error={fields.dueOn} />
            <Select label="Assigned to" name="assigneeId" defaultValue={ticket?.assigneeId ?? ''} error={fields.assigneeId}
              options={[['', 'Nobody yet'], ...members.items.map((m) => [m.id, m.name])]} />
          </div>
          <SubmitButton busy={busy} busyLabel="Saving…">{ticket ? 'Save changes' : 'Add ticket'}</SubmitButton>
          {ticket && (
            <DeleteButton label="Delete ticket" warning="This can’t be undone. To keep a record, close the ticket instead."
              onDelete={async () => { await api(`/tickets/${ticket.id}`, { method: 'DELETE' }); onSaved(); }} />
          )}
        </form>
      )}
    </Modal>
  );
}
