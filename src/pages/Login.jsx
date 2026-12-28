import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { banner, btn, card, input, label, link, text } from '../components/ui';

function friendlyAuthError(code) {
  switch (code) {
    case 'auth/invalid-email':
      return 'That email address doesn’t look right. Please check it.';
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Email or password is incorrect.';
    case 'auth/too-many-requests':
      return 'Too many tries. Please wait a few minutes, then try again.';
    default:
      return 'We couldn’t log you in. Please try again.';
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
        setError('This account isn’t fully set up yet. Please contact A-Eye.');
        setSubmitting(false);
        return;
      }

      const role = userDocSnap.data().role;

      if (role === 'clinic') {
        navigate('/clinic', { replace: true });
      } else if (role === 'admin') {
        navigate('/admin', { replace: true });
      } else {
        setError('This account can’t use the clinic or admin portal yet. Please contact A-Eye.');
      }
    } catch (err) {
      console.error(err);
      setError(friendlyAuthError(err.code));
    } finally {
      setSubmitting(false);
    }
  }

  const redirectReason = location.state?.reason;

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Hero panel: a short strip on phones, the left 42% on larger screens */}
      <div className="aeye-hero relative flex flex-col justify-between overflow-hidden px-6 py-8 text-white md:w-[42%] md:px-12 md:py-14 lg:px-14 lg:py-16">
        <div
          aria-hidden="true"
          className="aeye-breathe pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-sunshine/25 md:-right-20 md:-top-20 md:size-80"
        />

        <div className="relative">
          <div className="flex items-center gap-3 md:block">
            <img src="/logo.png" alt="" className="size-12 md:size-16" />
            <div className="md:mt-6">
              <p className="font-sans text-sm font-medium text-white/80">Clinic and admin portal</p>
              <h1 className={`mt-1 ${text.hero}`}>A-Eye</h1>
            </div>
          </div>
          <p className="mt-4 max-w-xs font-sans text-base leading-relaxed text-white/90 md:mt-6">
            Helps people who used the A-Eye app get checked by a nearby
            eye clinic.
          </p>
        </div>

        <p className="relative mt-10 hidden max-w-xs font-sans text-sm leading-relaxed text-white/80 md:block">
          Clinics set their open dates and mark which patients came.
          Admins review clinic applications and see overall totals only.
          A person's eye check results are never shown here.
        </p>
      </div>

      {/* Log in form */}
      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6 md:px-12">
        <div className="w-full max-w-md">
          <div className={card}>
            <h2 className={text.pageTitle}>Log in</h2>
            <p className={`mt-1 ${text.sub}`}>
              Use the email and password for your clinic or admin account.
            </p>

            {redirectReason && (
              <div role="status" className={`mt-5 ${banner.attention}`}>
                {redirectReason}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
              <div>
                <label htmlFor="email" className={label}>
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={input}
                  placeholder="you@clinic.com"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <label htmlFor="password" className="font-sans text-sm font-medium text-ink">
                    Password
                  </label>
                  <Link to="/forgot-password" className={`text-sm ${link}`}>
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${input} pr-20`}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 min-h-9 -translate-y-1/2 rounded-full px-3 font-sans text-sm font-semibold text-primary hover:bg-surface-tint focus:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              {error && (
                <div role="alert" className={banner.error}>
                  {error}
                </div>
              )}

              <button type="submit" disabled={submitting} className={`${btn.primary} w-full`}>
                {submitting ? 'Logging in…' : 'Log in'}
              </button>
            </form>
          </div>

          <div className={`mt-4 ${card}`}>
            <p className={text.body}>
              New clinic?{' '}
              <Link to="/clinic-signup" className={link}>
                Apply to join A-Eye
              </Link>
            </p>
            <p className={`mt-1 ${text.sub}`}>
              Once A-Eye approves your clinic, we'll email you a link to
              set your password.
            </p>
          </div>

          <p className={`mt-4 px-2 ${text.caption}`}>
            Can't log in? Click "Forgot password?" above, or contact A-Eye.
          </p>
        </div>
      </div>
    </div>
  );
}
