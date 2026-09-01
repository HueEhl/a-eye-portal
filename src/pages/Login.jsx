// src/pages/Login.jsx
//
// One login form for both Clinic and Admin users. After Firebase Auth
// confirms the email/password, we read the `role` field from that user's
// Firestore doc (users/{uid}) and send them to /clinic or /admin.

import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

function friendlyAuthError(code) {
  switch (code) {
    case 'auth/invalid-email':
      return 'That email address doesn’t look right.';
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Email or password is incorrect.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return 'Something went wrong signing you in. Please try again.';
  }
}

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const uid = credential.user.uid;

      const userDocRef = doc(db, 'users', uid);
      const userDocSnap = await getDoc(userDocRef);

      if (!userDocSnap.exists()) {
        setError('We found your login, but no profile is set up for this account yet. Contact your administrator.');
        setSubmitting(false);
        return;
      }

      const role = userDocSnap.data().role;

      if (role === 'clinic') {
        navigate('/clinic', { replace: true });
      } else if (role === 'admin') {
        navigate('/admin', { replace: true });
      } else {
        setError('Your account doesn’t have clinic or admin access assigned yet. Contact your administrator.');
      }
    } catch (err) {
      console.error(err);
      setError(friendlyAuthError(err.code));
    } finally {
      setSubmitting(false);
    }
  }

  // If ProtectedRoute redirected here, it may have passed along why.
  const redirectReason = location.state?.reason;

  return (
    <div className="min-h-screen bg-paper-100 flex flex-col md:flex-row">
      {/* Brand panel */}
      <div className="relative md:w-[42%] bg-gradient-to-br from-ink-900 via-ink-900 to-ink-700 text-paper-100 flex flex-col justify-between overflow-hidden px-8 py-10 md:px-14 md:py-16">
        {/* Soft glow behind the logo, echoing the star's own glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-amber-500/20 blur-3xl md:-right-10 md:-top-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-16 h-64 w-64 rounded-full bg-ink-500/40 blur-3xl"
        />

        <div className="relative">
          <img src="/logo.png" alt="A-Eye" className="h-16 w-16 drop-shadow-lg" />
          <p className="mt-6 font-sans text-xs tracking-[0.25em] uppercase text-amber-300">
            Clinic &amp; Admin Portal
          </p>
          <h1 className="mt-3 font-display text-4xl md:text-5xl font-semibold leading-tight">
            A-Eye
          </h1>
          <p className="mt-6 max-w-xs font-sans text-sm leading-relaxed text-paper-200/80">
            The referral bridge between an eye screening and the clinic that
            follows up on it.
          </p>
        </div>

        <div className="relative hidden md:block">
          <p className="font-sans text-xs leading-relaxed text-paper-200/60 max-w-xs">
            Clinics manage availability and mark appointment outcomes.
            Admins review clinic enrollment and aggregated reporting only —
            individual screening results stay private to the user.
          </p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 items-center justify-center px-6 py-12 md:px-12">
        <div className="w-full max-w-sm">
          <h2 className="font-display text-2xl text-ink-900">Sign in</h2>
          <p className="mt-2 font-sans text-sm text-slate-600">
            Use the email and password provided when your clinic or admin
            account was set up.
          </p>

          {redirectReason && (
            <div className="mt-6 rounded-lg border border-amber-300 bg-amber-300/15 px-4 py-3 font-sans text-sm text-amber-600">
              {redirectReason}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            <div>
              <label htmlFor="email" className="block font-sans text-sm font-medium text-ink-900">
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none transition focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                placeholder="you@clinic.com"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block font-sans text-sm font-medium text-ink-900">
                  Password
                </label>
                <Link to="/forgot-password" className="font-sans text-xs font-medium text-ink-900 underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 pr-16 font-sans text-sm text-ink-900 outline-none transition focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 font-sans text-xs font-medium text-slate-600 hover:text-ink-900"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-lg border border-rust-500/30 bg-rust-500/10 px-4 py-3 font-sans text-sm text-rust-600">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-ink-900 px-4 py-2.5 font-sans text-sm font-semibold text-paper-100 transition hover:bg-ink-700 focus:outline-none focus:ring-2 focus:ring-ink-500/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="mt-8 font-sans text-xs text-slate-400">
            Trouble signing in? Contact your A-Eye administrator — accounts
            for clinics and admins are created manually, there's no
            self-service sign-up here.
          </p>

          <p className="mt-2 font-sans text-xs text-slate-400">
            New clinic?{' '}
            <Link to="/clinic-signup" className="font-medium text-ink-900 underline">
              Apply to join the network
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
