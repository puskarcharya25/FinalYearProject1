import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout.jsx';
import { Field, Notice, SubmitButton, useSubmit } from '../components/form.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

export default function ResetPassword() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [token] = useState(() => window.location.hash.slice(1));
  const { busy, error, fields, onSubmit } = useSubmit(async ({ password }) => {
    await api('/auth/reset', { method: 'POST', body: { token, password } });
    await refresh();
    navigate('/', { replace: true });
  });
  return (
    <AuthLayout title="Choose a new password" subtitle="You’ll be logged out on your other devices.">
      {error && <Notice>{error}</Notice>}
      {!token && <Notice>This link is incomplete. Open the full link from the email, or ask for a new one.</Notice>}
      {token && (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 8 characters." error={fields.password} />
          <SubmitButton busy={busy} busyLabel="Saving password…">Save password</SubmitButton>
        </form>
      )}
      <p className="mt-6"><Link to="/forgot-password" className="font-semibold text-brand-deep underline-offset-4 hover:underline">Ask for a new link</Link></p>
    </AuthLayout>
  );
}
