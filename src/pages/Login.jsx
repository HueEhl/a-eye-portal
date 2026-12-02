import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

const GROUP_MEMBERS = [
  {
    name: 'Ursus Leo Del Mar Lauron',
    image: '/me.jfif',
  },
  {
    name: 'April Rayne Pajulas',
    image: '/her.jfif',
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

  return (
    <div className="min-h-screen bg-paper-100 flex flex-col md:flex-row">
      {/* LEFT PANEL: Course Banner + Group Members + A-Eye Branding */}
      <div className="relative md:w-[48%] lg:w-[46%] bg-gradient-to-br from-ink-900 via-ink-900 to-ink-700 text-paper-100 flex flex-col justify-between overflow-hidden px-6 py-8 md:px-10 md:py-10">
        {/* Ambient Glow Orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-amber-500/20 blur-3xl md:-right-10 md:-top-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-16 h-64 w-64 rounded-full bg-ink-500/40 blur-3xl"
        />

        {/* Top Header: A-Eye Brand + Required Course Title */}
        <div className="relative">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo.png"
              alt="A-Eye"
              className="h-12 w-12 drop-shadow-lg transition-transform duration-500 hover:rotate-12 hover:scale-110"
            />
            <div>
              <p className="font-sans text-[11px] tracking-[0.25em] uppercase text-amber-300">
                Clinic &amp; Admin Portal
              </p>
              <h1 className="font-display text-2xl md:text-3xl font-semibold leading-none mt-1">
                A-Eye
              </h1>
            </div>
          </div>

          {/* Prominent Course & Section Banner */}
          <div className="mt-6 rounded-2xl border border-amber-300/30 bg-white/5 p-5 backdrop-blur-md shadow-xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-300/15 px-3 py-1 text-[11px] font-semibold tracking-widest uppercase text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-pulse" />
              FREISM Branch Deployment
            </div>
            <h2 className="mt-3 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              82235 - FREE ELECTIVE 4
            </h2>
            <p className="mt-1 font-sans text-lg sm:text-xl font-extrabold tracking-widest uppercase text-amber-300">
              FREISM - 4B
            </p>
          </div>

          {/* Group Members Grid */}
          <div className="mt-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-sans text-xs font-bold tracking-[0.2em] uppercase text-amber-300">
                Group Members
              </h3>
              <span className="font-sans text-[11px] text-paper-200/60">
                {GROUP_MEMBERS.length} Members
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {GROUP_MEMBERS.map((member, index) => (
                <div
                  key={index}
                  className="group relative flex items-center gap-3 rounded-xl border