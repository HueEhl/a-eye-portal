import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

const GROUP_MEMBERS = [
  {
    name: 'Ursus Leo Del Mar Lauron',
    image: '/me.jfif',
    cringeQuote:
      '“There are 10 types of people in the world: those who understand binary, and those who dont”',
    stats: [
      { label: 'Visual Acuity', value: '20/404 (Page Not Found)' },
      { label: 'Blood Type', value: 'Iced Caramel Latte w/ Steam milk (kopiko creamy white w/ sugar)' },
      { label: 'Favorite Coffee', value: 'O+' },
      { label: 'Appearance', value: 'Nothing ages you faster than a missing semicolon in production. (21yo)' },
    ],
  },
  {
    name: 'April Rayne Pajulas',
    image: '/her.jfif',
    cringeQuote:
      '“My eyes see everything… except why this CSS div won’t center.”',
    stats: [
      { label: 'Visual Acuity', value: '20/10 (Spots typos in another zip code)' },
      { label: 'Patience Level', value: '0.02% (Critically Low)' },
      { label: 'Side-Eye Power', value: '9,850 PSI' },
      { label: 'Braincells Left', value: 'Carrying the entire team’s sanity' },
    ],
  },
];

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

  // Interactive Eye-Exam States
  const [unlockedCards, setUnlockedCards] = useState({});
  const [eyeDropsApplied, setEyeDropsApplied] = useState(false);
  const [scanCount, setScanCount] = useState(0);

  function toggleCardUnlock(index) {
    setUnlockedCards((prev) => ({ ...prev, [index]: !prev[index] }));
    setScanCount((c) => c + 1);
  }

  function unlockAll() {
    const all = {};
    GROUP_MEMBERS.forEach((_, i) => {
      all[i] = true;
    });
    setUnlockedCards(all);
    setScanCount((c) => c + 1);
  }

  function handleEyeDropsToggle() {
    setEyeDropsApplied((prev) => !prev);
    setScanCount((c) => c + 1);
  }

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

  const redirectReason = location.state?.reason;
  const allUnlocked =
    GROUP_MEMBERS.length > 0 && GROUP_MEMBERS.every((_, i) => unlockedCards[i]);

  return (
    <div className="min-h-screen bg-paper-100 flex flex-col md:flex-row">
      {/* LEFT PANEL: Interactive Eye-Exam Course & Group Showcase */}
      <div className="relative md:w-[50%] lg:w-[48%] bg-gradient-to-br from-ink-900 via-ink-900 to-ink-700 text-paper-100 flex flex-col justify-between overflow-hidden px-6 py-7 md:px-10 md:py-9">
        {/* Ambient Glow Orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-amber-500/20 blur-3xl animate-pulse"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-16 h-64 w-64 rounded-full bg-ink-500/40 blur-3xl"
        />

        {/* Subtle Snellen Eye-Chart Watermark in Background */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute right-5 top-24 flex flex-col items-center font-display font-black text-white/[0.04] leading-none tracking-[0.25em]"
        >
          <span className="text-6xl">E</span>
          <span className="text-4xl mt-2">F P</span>
          <span className="text-2xl mt-2">T O Z</span>
          <span className="text-lg mt-2">L P E D</span>
          <span className="text-xs mt-2">P E C F D</span>
        </div>

        {/* Top Section */}
        <div className="relative">
          {/* Brand Row + Dossier Action */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <img
                  src="/logo.png"
                  alt="A-Eye"
                  className="h-12 w-12 drop-shadow-lg transition-transform duration-700 hover:rotate-180 hover:scale-110"
                />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-300" />
                </span>
              </div>
              <div>
                <p className="font-sans text-[10px] tracking-[0.25em] uppercase text-amber-300">
                  Clinic &amp; Admin Portal
                </p>
                <h1 className="font-display text-2xl font-semibold leading-none mt-1">
                  A-Eye
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={unlockAll}
              className="rounded-full border border-amber-300/50 bg-amber-300/15 px-3.5 py-1.5 font-sans text-xs font-semibold text-amber-300 transition-all hover:bg-amber-300 hover:text-ink-900 cursor-pointer"
            >
              {allUnlocked ? 'Cringe Unlocked' : 'Unlock Cringe & Stats'}
            </button>
          </div>

          {/* Prominent Required Course & Section Banner */}
          <div className="mt-5 rounded-2xl border-2 border-amber-300/40 bg-white/[0.07] p-5 backdrop-blur-md shadow-2xl transition-all duration-300 hover:border-amber-300">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 rounded-full bg-amber-300/20 px-3 py-0.5 text-[10px] font-bold tracking-widest uppercase text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-ping" />
                FREISM Branch • Live Build
              </span>
              <span className="font-mono text-[11px] text-paper-200/70">
                SCANS: {scanCount}
              </span>
            </div>

            <h2 className="mt-2.5 font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white">
              82235 - FREE ELECTIVE 4
            </h2>
            <p className="mt-1 font-sans text-xl sm:text-2xl font-black tracking-[0.2em] uppercase text-amber-300">
              FREISM - 4B
            </p>
          </div>

          {/* Interactive Group Members Section */}
          <div className="mt-5">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-sans text-xs font-extrabold tracking-[0.22em] uppercase text-amber-300">
                Group Members ({GROUP_MEMBERS.length})
              </h3>
              <span className="font-sans text-[11px] text-paper-200/70 italic">
                Click card for cringe quote &amp; funny stats
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {GROUP_MEMBERS.map((member, index) => {
                const isUnlocked = !!unlockedCards[index];
                const isSharp = eyeDropsApplied || isUnlocked;

                return (
                  <div
                    key={index}
                    onClick={() => toggleCardUnlock(index)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleCardUnlock(index);
                      }
                    }}
                    className={`group relative overflow-hidden rounded-2xl border p-4 backdrop-blur-md transition-all duration-500 cursor-pointer select-none ${
                      isUnlocked
                        ? 'border-amber-300 bg-amber-300/15 shadow-xl shadow-amber-500/10 -translate-y-1'
                        : 'border-white/15 bg-white/[0.06] hover:-translate-y-1.5 hover:border-amber-300/70 hover:bg-white/10 hover:shadow-xl'
                    }`}
                  >
                    {/* Animated Retinal Scan Bar on Hover */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-amber-300 to-transparent opacity-0 transition-all duration-700 group-hover:opacity-100 group-hover:translate-y-24"
                    />

                    {/* Top Row: Avatar with Rotating Optic Ring + Name */}
                    <div className="flex items-center gap-3.5">
                      <div className="relative h-16 w-16 shrink-0">
                        <div
                          aria-hidden="true"
                          className="absolute -inset-1 rounded-full border-2 border-dashed border-amber-300/60 transition-transform duration-1000 group-hover:rotate-180"
                        />
                        <div className="relative h-full w-full overflow-hidden rounded-full border-2 border-amber-300 bg-ink-800 shadow-md">
                          <img
                            src={member.image}
                            alt={member.name}
                            className={`h-full w-full object-cover transition-all duration-500 group-hover:scale-110 ${
                              isSharp ? 'blur-0 scale-100' : 'blur-md scale-110'
                            }`}
                            onError={(e) => {
                              e.currentTarget.src = '/logo.png';
                            }}
                          />
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <span className="inline-block rounded-md bg-ink-900/70 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300 border border-amber-300/20">
                          {isUnlocked ? 'CRINGE EXPOSED' : 'CLICK TO INSPECT'}
                        </span>
                        <p className="mt-1.5 font-sans text-sm sm:text-base font-bold text-white leading-snug break-words group-hover:text-amber-200 transition-colors">
                          {member.name}
                        </p>
                      </div>
                    </div>

                    {/* Expandable Cringe Quote + Funny Stats */}
                    <div
                      className={`grid transition-all duration-500 ease-in-out ${
                        isUnlocked
                          ? 'grid-rows-[1fr] opacity-100 mt-3 pt-3 border-t border-amber-300/25'
                          : 'grid-rows-[0fr] opacity-0 mt-0 pt-0'
                      }`}
                    >
                      <div className="overflow-hidden space-y-2.5 font-sans text-xs">
                        {/* Cringe Quote Box */}
                        <div className="rounded-lg border border-amber-300/30 bg-ink-900/60 p-2.5 italic text-amber-200 leading-relaxed">
                          {member.cringeQuote}
                        </div>

                        {/* Funny Stats List */}
                        <div className="space-y-1">
                          {member.stats.map((stat, i) => (
                            <p key={i} className="text-paper-200/95">
                              <span className="font-bold text-amber-300">
                                {stat.label}:
                              </span>{' '}
                              {stat.value}
                            </p>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Section: Prominent Apply Eye Drops Bar + A-Eye Note */}
        <div className="relative mt-6 pt-4 border-t border-white/15 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border-2 border-amber-300/60 bg-amber-300/15 px-4 py-3.5 shadow-lg">
            <div>
              <p className="font-sans text-xs font-extrabold uppercase tracking-wider text-amber-300">
                {eyeDropsApplied ? '20/20 Clarity Active' : 'Portraits Blurry (Myopia Mode)'}
              </p>
              <p className="font-sans text-[11px] text-paper-200/85">
                {eyeDropsApplied
                  ? 'Eye drops applied—member photos are crystal clear.'
                  : 'Click Apply Eye Drops to sharpen the blurry portraits.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleEyeDropsToggle}
              className={`shrink-0 rounded-xl px-5 py-2.5 font-sans text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer shadow-lg ${
                eyeDropsApplied
                  ? 'bg-white/15 text-amber-200 border border-amber-300/40 hover:bg-white/25'
                  : 'bg-amber-300 text-ink-950 hover:bg-amber-200 hover:scale-105 ring-4 ring-amber-300/40 animate-bounce'
              }`}
            >
              {eyeDropsApplied ? 'Re-Blur Vision' : 'Apply Eye Drops'}
            </button>
          </div>

          <p className="font-sans text-xs leading-relaxed text-paper-200/70">
            The referral bridge between an eye screening and the clinic that
            follows up on it. Clinics manage availability and appointment
            outcomes while individual screening results stay private.
          </p>
        </div>
      </div>

      {/* RIGHT PANEL: Untouched Sign-In Form */}
      <div className="flex flex-1 items-center justify-center px-6 py-12 md:px-12">
        <div className="w-full max-w-sm">
          <h2 className="font-display text-2xl text-ink-900">Sign in</h2>
          <p className="mt-2 font-sans text-sm text-slate-600">
            Sign in with your clinic or admin email and password.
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

          <div className="mt-8 rounded-lg border border-paper-300 bg-white px-4 py-3">
            <p className="font-sans text-sm text-ink-900">
              New clinic?{' '}
              <Link to="/clinic-signup" className="font-semibold text-ink-900 underline">
                Apply to join A-Eye
              </Link>
            </p>
            <p className="mt-1 font-sans text-xs text-slate-600">
              Once an administrator approves your application, you'll get an
              email with a link to set your password.
            </p>
          </div>

          <p className="mt-4 font-sans text-xs text-slate-400">
            Trouble signing in? Use "Forgot password?" above, or contact your
            A-Eye administrator.
          </p>
        </div>
      </div>
    </div>
  );
}