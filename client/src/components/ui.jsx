import { Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useAuth } from '../lib/auth.jsx';

const LOOKS = {
  primary: 'bg-brand text-white hover:bg-brand-deep',
  outline: 'border border-brand bg-white text-brand-deep hover:bg-brand-soft',
  danger: 'bg-danger text-white hover:opacity-90',
};
export function Button({ look = 'primary', className = '', type = 'button', ...props }) {
  return <button type={type} className={`inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 font-bold disabled:opacity-60 ${LOOKS[look]} ${className}`} {...props} />;
}

export function Page({ title, text, action, narrow, children }) {
  const { workspace } = useAuth();
  return (
    <div className={`mx-auto w-full ${narrow ? 'max-w-3xl' : 'max-w-5xl'}`}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-muted">{workspace.name}</p>
          <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          {text && <p className="mt-0.5 max-w-[65ch] text-muted">{text}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

export const Panel = ({ className = '', ...props }) => (
  <section className={`rounded-2xl border border-line bg-white ${className}`} {...props} />
);

export function LoadState({ error, loading, onRetry }) {
  if (error) {
    return (
      <p role="alert" className="mb-5 rounded-xl bg-danger-soft px-4 py-3 text-danger">
        {error} {onRetry && <button onClick={onRetry} className="font-bold underline">Try again</button>}
      </p>
    );
  }
  return loading ? <p role="status" className="text-muted">Loading…</p> : null;
}

export function Empty({ title, text, children }) {
  return (
    <Panel className="px-6 py-12 text-center">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mx-auto mt-1 mb-5 max-w-md text-muted">{text}</p>
      {children}
    </Panel>
  );
}

export function SearchBox({ label, value, onChange }) {
  return (
    <label className="relative block w-full sm:w-72">
      <span className="sr-only">{label}</span>
      <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input type="search" placeholder={label} value={value} onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-full border border-field bg-white pr-4 pl-10 placeholder:text-muted" />
    </label>
  );
}

// A small window above the page. The browser handles focus and the Escape key.
export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto max-h-[92dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-6 text-ink backdrop:bg-ink/40">
      <div className="mb-4 flex items-center justify-between">
        <h2 id={titleId} className="text-xl font-extrabold tracking-tight">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid size-10 place-items-center rounded-xl text-muted hover:bg-mist hover:text-ink"><X size={19} /></button>
      </div>
      {children}
    </dialog>
  );
}

// Asks once more before deleting.
export function DeleteButton({ label, warning, onDelete }) {
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState({ busy: false, error: '' });
  const remove = async () => {
    setState({ busy: true, error: '' });
    try { await onDelete(); } catch (err) { setState({ busy: false, error: err.message }); }
  };
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className="rounded font-semibold text-danger underline-offset-4 hover:underline">{label}</button>;
  return (
    <div className="w-full rounded-xl bg-danger-soft px-4 py-3">
      <p className="mb-3">{warning}</p>
      {state.error && <p role="alert" className="mb-3 text-danger">{state.error}</p>}
      <div className="flex gap-3">
        <Button look="danger" disabled={state.busy} onClick={remove}>{state.busy ? 'Deleting…' : label}</Button>
        <button type="button" onClick={() => setAsking(false)} className="font-semibold">Keep it</button>
      </div>
    </div>
  );
}

const TONES = { danger: 'bg-danger-soft text-danger', brand: 'bg-brand-soft text-brand-deep', quiet: 'bg-mist text-muted' };
export const Tag = ({ tone = 'quiet', children }) => (
  <span className={`inline-block rounded-md px-2 text-sm font-semibold whitespace-nowrap ${TONES[tone]}`}>{children}</span>
);

export const PRIORITIES = { high: ['High', 'danger'], normal: ['Normal', 'brand'], low: ['Low', 'quiet'] };
export function Priority({ value }) {
  const [label, tone] = PRIORITIES[value];
  return <Tag tone={tone}>{label}</Tag>;
}

export function Switch({ label, checked, onChange, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full disabled:opacity-60 ${checked ? 'bg-brand' : 'bg-field'}`}>
      <span className={`absolute top-1 left-1 size-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  );
}
