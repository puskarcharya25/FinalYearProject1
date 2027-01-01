import { Eye, EyeOff } from 'lucide-react';
import { useId, useState } from 'react';

export function Field({ label, error, hint, type = 'text', ...input }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = type === 'password';
  const note = error || hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && shown ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={`h-11 w-full rounded-xl border bg-white px-3 placeholder:text-muted/70 ${isPassword ? 'pr-11' : ''} ${error ? 'border-danger' : 'border-field'}`}
          {...input}
        />
        {isPassword && (
          <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl text-muted hover:text-ink">
            {shown ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {note && <p id={`${id}-note`} className={`mt-1 text-sm ${error ? 'text-danger' : 'text-muted'}`}>{note}</p>}
    </div>
  );
}

function Labelled({ label, error, hint, children }) {
  const id = useId();
  const note = error || hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? `${id}-note` : undefined,
        className: `w-full rounded-xl border bg-white px-3 placeholder:text-muted/70 ${error ? 'border-danger' : 'border-field'}` })}
      {note && <p id={`${id}-note`} className={`mt-1 text-sm ${error ? 'text-danger' : 'text-muted'}`}>{note}</p>}
    </div>
  );
}

export function TextArea({ label, error, hint, rows = 3, ...input }) {
  return (
    <Labelled label={label} error={error} hint={hint}>
      {({ className, ...a11y }) => <textarea rows={rows} className={`${className} block py-2`} {...a11y} {...input} />}
    </Labelled>
  );
}

// options: [[value, label], …]
export function Select({ label, error, hint, options, ...input }) {
  return (
    <Labelled label={label} error={error} hint={hint}>
      {({ className, ...a11y }) => (
        <select className={`${className} h-11`} {...a11y} {...input}>
          {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      )}
    </Labelled>
  );
}

export function SubmitButton({ busy, busyLabel, children }) {
  return (
    <button disabled={busy} className="h-11 w-full rounded-xl bg-brand font-semibold text-white hover:bg-brand-deep disabled:opacity-60">
      {busy ? busyLabel : children}
    </button>
  );
}

export function Notice({ tone = 'error', children }) {
  const look = tone === 'error' ? 'bg-danger-soft text-danger' : 'bg-brand-soft text-ink';
  return <p role={tone === 'error' ? 'alert' : 'status'} className={`mb-5 rounded-xl px-4 py-3 ${look}`}>{children}</p>;
}

// A plain link: the whole page has to leave for Google and come back.
export function GoogleButton() {
  return (
    <>
      <a href="/api/auth/google" className="flex h-11 items-center justify-center gap-3 rounded-xl border border-field bg-white font-medium hover:bg-mist">
        <svg viewBox="0 0 48 48" className="size-5" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        Continue with Google
      </a>
      <div className="my-5 flex items-center gap-3 text-sm text-muted">
        <span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" />
      </div>
    </>
  );
}

// Shared submit handling: busy state plus errors for the form and each field.
export function useSubmit(action) {
  const [state, setState] = useState({ busy: false, error: '', fields: {} });
  const onSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setState({ busy: true, error: '', fields: {} });
    try {
      await action(Object.fromEntries(new FormData(form)));
      setState({ busy: false, error: '', fields: {} });
    } catch (err) {
      const fields = err.fields ?? {};
      setState({ busy: false, error: Object.keys(fields).length ? '' : err.message, fields });
      const first = [...form.elements].find((el) => fields[el.name]);
      first?.focus();
    }
  };
  return { ...state, onSubmit };
}
