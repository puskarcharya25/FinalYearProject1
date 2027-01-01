import { useState } from 'react';
import { useDebounced, useList } from '../lib/useResource.js';
import { Field } from './form.jsx';

function Results({ search, onPick }) {
  const { items } = useList('/contacts', { search });
  if (!items) return null;
  return (
    <ul className="mt-1 rounded-xl border border-line p-1">
      {items.length === 0 && <li className="px-3 py-2 text-muted">Nobody matches.</li>}
      {items.slice(0, 5).map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => onPick(c)} className="w-full truncate rounded-lg px-3 py-2 text-left hover:bg-mist">
            {c.name}{c.phone && <span className="text-muted">, {c.phone}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

// Finds one contact by typing, so it works with thousands of them.
export default function ContactPicker({ initial, error }) {
  const [picked, setPicked] = useState(initial);
  const [text, setText] = useState('');
  const search = useDebounced(text.trim());
  if (picked) {
    return (
      <div>
        <p className="mb-1 font-medium">Contact</p>
        <p className="flex h-11 items-center justify-between rounded-xl bg-mist px-3">
          <span className="truncate">{picked.name}</span>
          <button type="button" onClick={() => setPicked(null)} className="font-semibold text-brand-deep underline">Change</button>
        </p>
        <input type="hidden" name="contactId" value={picked.id} />
      </div>
    );
  }
  return (
    <div>
      <Field label="Contact (optional)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} placeholder="Type a name or phone number" autoComplete="off" error={error} />
      {search && <Results search={search} onPick={(c) => { setPicked(c); setText(''); }} />}
    </div>
  );
}
