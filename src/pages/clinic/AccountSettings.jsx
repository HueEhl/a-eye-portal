import { useState } from 'react';
import { btn, input, label, card } from '../../components/ui';
import { doc, updateDoc } from 'firebase/firestore';
import {
  updateEmail,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinicId } from '../../hooks/useClinicId';

export default function AccountSettings() {
  const { currentUser } = useAuth();
  const { clinId } = useClinicId();

  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailSaved, setEmailSaved] = useState(false);
  const [emailError, setEmailError] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  async function handleChangeEmail(e) {
    e.preventDefault();
    setEmailError('');

    if (!newEmail || !emailPassword) {
      setEmailError('Enter your new email and current password.');
      return;
    }

    setEmailSaving(true);
    try {
      const credential = EmailAuthProvider.credential(currentUser.email, emailPassword);
      await reauthenticateWithCredential(currentUser, credential);
      await updateEmail(currentUser, newEmail.trim());

      if (clinId) {
        await updateDoc(doc(db, 'clinics', clinId), { clin_loginEmail: newEmail.trim() });
      }

      setEmailSaved(true);
      setNewEmail('');
      setEmailPassword('');
      setTimeout(() => setEmailSaved(false), 1500);
    } catch (err) {
      console.error(err);
      const message =
        err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential'
          ? 'Current password is incorrect.'
          : err.code === 'auth/email-already-in-use'
          ? 'That email is already in use by another account.'
          : 'Could not update your email. Try again.';
      setEmailError(message);
    } finally {
      setEmailSaving(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPasswordError('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('Fill in all three fields.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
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

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
        <form onSubmit={handleChangeEmail} className="space-y-3 rounded-lg border border-paper-300 p-4">
          <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
            Change login email
          </p>
          <div>
            <label htmlFor="newEmail" className={label}>New email address</label>
            <input
              id="newEmail"
              type="email"
              autoComplete="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className={`${input} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="emailPassword" className={label}>Current password</label>
            <input
              id="emailPassword"
              type="password"
              autoComplete="current-password"
              value={emailPassword}
              onChange={(e) => setEmailPassword(e.target.value)}
              className={`${input} mt-1`}
            />
            <p className="mt-1 font-sans text-xs text-slate-400">Needed to confirm it's you.</p>
          </div>
          {emailError && <p role="alert" className="font-sans text-xs text-rust-600">{emailError}</p>}
          <button type="submit" disabled={emailSaving} className={btn.primary}>
            {emailSaved ? 'Saved!' : emailSaving ? 'Updating…' : 'Update email'}
          </button>
        </form>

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
            <p className="mt-1 font-sans text-xs text-slate-400">At least 6 characters.</p>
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