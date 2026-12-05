import { useState } from 'react';
import { btn, input, label, card } from '../../components/ui';
import {
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import { useAuth } from '../../context/AuthContext';
import PasswordChecklist from '../../components/PasswordChecklist';
import { isStrongPassword } from '../../utils/password';

export default function AccountSettings() {
  const { currentUser } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  async function handleChangePassword(e) {
    e.preventDefault();
    setPasswordError('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('Fill in all three fields.');
      return;
    }
    if (!isStrongPassword(newPassword)) {
      setPasswordError('Your new password does not meet all the requirements below it.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setPasswordSaving(true);
    try {
      const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
      await reauthenticateWithCredential(currentUser, credential);
      await updatePassword(currentUser, newPassword);

      setPasswordSaved(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSaved(false), 1500);
    } catch (err) {
      console.error(err);
      const message =
        err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential'
          ? 'Current password is incorrect.'
          : 'Could not update your password. Try again.';
      setPasswordError(message);
    } finally {
      setPasswordSaving(false);
    }
  }

  return (
    <section className={card}>
      <h3 className="font-display text-lg text-ink-900">Account settings</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Currently signed in as <strong>{currentUser?.email}</strong>.
      </p>

      <div className="mt-5">
        <form onSubmit={handleChangePassword} className="space-y-3 rounded-lg border border-paper-300 p-4">
          <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
            Change password
          </p>
          <div>
            <label htmlFor="currentPassword" className={label}>Current password</label>
            <input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className={`${input} mt-1`}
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
              className={`${input} mt-1`}
            />
            <PasswordChecklist password={newPassword} />
          </div>
          <div>
            <label htmlFor="confirmPassword" className={label}>Confirm new password</label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={`${input} mt-1`}
            />
          </div>
          {passwordError && <p role="alert" className="font-sans text-xs text-rust-600">{passwordError}</p>}
          <button type="submit" disabled={passwordSaving} className={btn.primary}>
            {passwordSaved ? 'Saved!' : passwordSaving ? 'Updating…' : 'Update password'}
          </button>
        </form>
      </div>
    </section>
  );
}