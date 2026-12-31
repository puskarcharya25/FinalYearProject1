import { Link } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout.jsx';
import { Field, GoogleButton, Notice, SubmitButton, useSubmit } from '../components/form.jsx';
import { useAuth } from '../lib/auth.jsx';

export default function Signup() {
  const { signup } = useAuth();
  const { busy, error, fields, onSubmit } = useSubmit(signup);
  return (
    <AuthLayout title="Create your account" subtitle="Set up an inbox your whole team can share.">
      {error && <Notice>{error}</Notice>}
      <GoogleButton />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Your name" name="name" autoComplete="name" error={fields.name} />
        <Field label="Business name" name="businessName" autoComplete="organization" error={fields.businessName} />
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@business.com" error={fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" hint="At least 8 characters." error={fields.password} />
        <SubmitButton busy={busy} busyLabel="Creating account…">Create account</SubmitButton>
      </form>
      <p className="mt-6 text-muted">
        Already have an account? <Link to="/login" className="font-semibold text-violet-deep underline-offset-4 hover:underline">Log in</Link>
      </p>
    </AuthLayout>
  );
}
