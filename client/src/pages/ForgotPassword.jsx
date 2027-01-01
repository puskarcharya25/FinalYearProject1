import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout.jsx';
import { Field, Notice, SubmitButton, useSubmit } from '../components/form.jsx';
import { api } from '../lib/api.js';

export default function ForgotPassword() {
  const [sent, setSent] = useState(null);
  const { busy, error, fields, onSubmit } = useSubmit(async (body) => {
    setSent(await api('/auth/forgot', { method: 'POST', body }));
  });
  return (
    <AuthLayout title="Reset your password" subtitle="We’ll send a link to choose a new one.">
      {error && <Notice>{error}</Notice>}
      {sent ? (
        <Notice tone="info">
          {sent.inTerminal
            ? 'Email isn’t set up yet, so if that address has an account, the link is printed in the terminal running Optimus.'
            : 'If that address has an account, the link is on its way. It works for one hour.'}
        </Notice>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@business.com" error={fields.email} />
          <SubmitButton busy={busy} busyLabel="Sending link…">Send link</SubmitButton>
        </form>
      )}
      <p className="mt-6"><Link to="/login" className="font-semibold text-brand-deep underline-offset-4 hover:underline">Back to log in</Link></p>
    </AuthLayout>
  );
}
