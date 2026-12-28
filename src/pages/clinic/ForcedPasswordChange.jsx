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
import { banner, btn, card, hero, input, label } from '../../components/ui';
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
      setError('Please fill in all three boxes.');
      return;
    }
    if (!isStrongPassword(newPassword)) {
      setError('Your new password is missing something from the list below it.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Your new password can’t be the same as the temporary one.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The two new passwords are not the same.');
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
          ? 'That temporary password is wrong.'
          : 'We couldn’t change your password. Please try again.';
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-md">
        <div className={hero}>
          <h2 className="relative font-sans text-2xl font-bold leading-tight sm:text-[1.75rem]">Make your own password</h2>
          <p className="relative mt-2 font-sans text-base text-white/90">
            You logged in with a temporary password. Please make your own password before you continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} className={`mt-4 space-y-5 ${card}`} noValidate>
          <div>
            <label htmlFor="tempPassword" className={label}>Temporary password</label>
            <input
              id="tempPassword"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className={input}
            />
          </div>
          <div>
            <label htmlFor="newPassword" className={label}>New password</label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={input}
            />
            <PasswordChecklist password={newPassword} />
          </div>
          <div>
            <label htmlFor="confirmPassword" className={label}>Type the new password again</label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={input}
            />
          </div>

          {error && (
            <p role="alert" className={banner.error}>{error}</p>
          )}

          <button type="submit" disabled={saving} className={`${btn.primary} w-full`}>
            {saving ? 'Saving…' : 'Save and continue'}
          </button>
        </form>

        <button onClick={logout} className={`${btn.plain} mt-3`}>
          Log out instead
        </button>
      </div>
    </div>
  );
}
