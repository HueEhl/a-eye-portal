import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebase';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSent(true);
    } catch (err) {
      console.error(err);
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper-100 px-6">
      <div className="w-full max-w-sm">
        <h1 className="font-display text-2xl text-ink-900">Reset your password</h1>

        {sent ? (
          <>
            <p className="mt-3 font-sans text-sm text-slate-600">
              If <strong>{email}</strong> has an account, we sent it a link
              to make a new password. Check your inbox and your spam folder.
            </p>
            <Link to="/login" className="mt-6 inline-block font-sans text-sm font-semibold text-ink-900 underline">
              Back to login
            </Link>
          </>
        ) : (
          <>
            <p className="mt-2 font-sans text-sm text-slate-600">
              Type the email you use to log in. We'll send you a link to make a new password.
            </p>
            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="email" className="block font-sans text-sm font-medium text-ink-900">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                />
              </div>

              {error && (
                <p role="alert" className="font-sans text-sm text-rust-600">{error}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-ink-900 px-4 py-2.5 font-sans text-sm font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Sending…' : 'Send link'}
              </button>
            </form>

            <Link to="/login" className="mt-6 block font-sans text-xs text-slate-400 underline">
              Back to login
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
