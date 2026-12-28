import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebase';
import { banner, btn, card, input, label, link, text } from '../components/ui';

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
    <div className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
      <div className={`w-full max-w-md ${card}`}>
        <h1 className={text.pageTitle}>Reset your password</h1>

        {sent ? (
          <>
            <p role="status" className={`mt-4 ${banner.success}`}>
              If <strong>{email}</strong> has an account, we sent it a link
              to make a new password. Check your inbox and your spam folder.
            </p>
            <Link to="/login" className={`${btn.secondary} mt-6`}>
              Back to login
            </Link>
          </>
        ) : (
          <>
            <p className={`mt-1 ${text.sub}`}>
              Type the email you use to log in. We'll send you a link to make a new password.
            </p>
            <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
              <div>
                <label htmlFor="email" className={label}>
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={input}
                />
              </div>

              {error && (
                <p role="alert" className={banner.error}>{error}</p>
              )}

              <button type="submit" disabled={submitting} className={`${btn.primary} w-full`}>
                {submitting ? 'Sending…' : 'Send link'}
              </button>
            </form>

            <Link to="/login" className={`mt-5 inline-block text-sm ${link}`}>
              Back to login
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
