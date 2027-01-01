import { Link, useSearchParams } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout.jsx';
import { Field, GoogleButton, Notice, SubmitButton, useSubmit } from '../components/form.jsx';
import { useAuth } from '../lib/auth.jsx';

const GOOGLE_ERRORS = {
  google_setup: 'Google login isn’t set up on this server yet. Use your email and password for now.',
  google_cancelled: 'Google login was cancelled. Try again, or use your email and password.',
  google_expired: 'That Google login expired. Try again.',
  google_failed: 'Google couldn’t confirm your login. Try again.',
  google_unverified: 'Verify your email address with Google first, then try again.',
  google_other: 'This email is connected to a different Google account. Use that one, or your password.',
};

export default function Login() {
  const { login } = useAuth();
  const [params] = useSearchParams();
  const { busy, error, fields, onSubmit } = useSubmit(login);
  const connecting = params.get('connect') === 'google';
  const googleError = GOOGLE_ERRORS[params.get('error')];

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to your Optimus account.">
      {error ? <Notice>{error}</Notice>
        : googleError ? <Notice>{googleError}</Notice>
        : connecting && (
          <Notice tone="info">
            You already have an account with this email. Log in with your password once to connect Google.
          </Notice>
        )}
      {!connecting && <GoogleButton />}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@business.com" error={fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" error={fields.password} />
        <p className="text-right text-sm"><Link to="/forgot-password" className="font-semibold text-brand-deep underline-offset-4 hover:underline">Forgot password?</Link></p>
        <SubmitButton busy={busy} busyLabel="Logging in…">{connecting ? 'Log in and connect Google' : 'Log in'}</SubmitButton>
      </form>
      <p className="mt-6 text-muted">
        New here? <Link to="/signup" className="font-semibold text-brand-deep underline-offset-4 hover:underline">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
