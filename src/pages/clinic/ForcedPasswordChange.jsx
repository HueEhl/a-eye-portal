// src/pages/clinic/ForcedPasswordChange.jsx
//
// Shown instead of the normal dashboard when users/{uid}.mustChangePassword
// is true — set by Admin at account creation (EnrollmentRequests.jsx),
// since every clinic starts on a temporary password Admin typed in.
// Blocks access to the rest of the portal until a real password is set.
//
// Firebase requires re-authentication for a password change even right
// after logging in, so this asks for the (temporary) current password
// as part of the form, same pattern as AccountSettings.jsx.

import { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { updatePassword, reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import PasswordChecklist from '../../components/PasswordChecklist';
import { isStrongPassword } from '../../utils/password';

export default function ForcedPasswordChange() {
  const { currentUser, logout } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Fill in all three fields.');
      return;
    }
    if (!isStrongPassword(newPassword)) {
      setError('Your new password does not meet all the requirements below it.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('New password must be different from the temporary one.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
      await reauthenticateWithCredential(currentUser, credential);
      await updatePassword(currentUser, newPassword);

      // Clears the gate — ClinicDashboard.jsx listens to this same
      // field live, so it moves past this screen automatically once
      // this write lands, no extra reload needed.
      await updateDoc(doc(db, 'users', currentUser.uid), { mustChangePassword: false });
    } catch (err) {
      console.error(err);
      const message =
        err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential'
          ? 'That temporary password is incorrect.'
          : 'Could not update your password. Try again.';
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper-100 px-6">
      <div className="w-full max-w-sm">
        <h2 className="font-display text-2xl text-ink-900">Set your password</h2>
        <p className="mt-2 font-sans text-sm text-slate-600">
          You're signing in with a temporary password. Choose a new one before continuing.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="tempPassword" className="block font-sans text-sm font-medium text-ink-900">Temporary password</label>
            <input
              id="tempPassword"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
            />
          </div>
          <div>
            <label htmlFor="newPassword" className="block font-sans text-sm font-medium text-ink-900">New password</label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
            />
            <PasswordChecklist password={newPassword} />
          </div>
          <div>
            <label htmlFor="confirmPassword" className="block font-sans text-sm font-medium text-ink-900">Confirm new password</label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
            />
          </div>

          {error && (
            <p role="alert" className="font-sans text-sm text-rust-600">{error}</p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-ink-900 px-4 py-2.5 font-sans text-sm font-semibold text-paper-100 transition-all duration-200 hover:bg-ink-700 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Set password and continue'}
          </button>
        </form>

        <button onClick={logout} className="mt-6 font-sans text-xs text-slate-400 underline">
          Sign out instead
        </button>
      </div>
    </div>
  );
}