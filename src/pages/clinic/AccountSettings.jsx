// src/pages/clinic/AccountSettings.jsx
//
// Lets the logged-in clinic change their LOGIN email/password (Firebase
// Auth credentials) — separate from their business info in
// ClinicProfile.jsx. Firebase requires a "recent login" for both of
// these sensitive changes, so both forms ask for the current password
// to re-authenticate first, right before making the change.
//
// If the login email changes, this also updates clin_loginEmail on
// clinics/{clinId} so Admin's Enrollment screen (which displays that
// field) stays accurate.

import { useState } from 'react';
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
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Account settings</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Currently signed in as <strong>{currentUser?.email}</strong>.
      </p>

      <form onSubmit={handleChangeEmail} className="mt-5 space-y-3 rounded-lg border border-paper-300 p-4">
        <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
          Change login email
        </p>
        <input
          type="email"
          placeholder="New email address"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          className="w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
        />
        <input
          type="password"
          placeholder="Current password (to confirm it's you)"
          value={emailPassword}
          onChange={(e) => setEmailPassword(e.target.value)}
          className="w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
        />
        {emailError && <p role="alert" className="font-sans text-xs text-rust-600">{emailError}</p>}
        <button
          type="submit"
          disabled={emailSaving}
          className="rounded-lg bg-ink-900 px-4 py-2 font-sans text-xs font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {emailSaved ? 'Saved!' : emailSaving ? 'Updating…' : 'Update email'}
        </button>
      </form>

      <form onSubmit={handleChangePassword} className="mt-4 space-y-3 rounded-lg border border-paper-300 p-4">
        <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
          Change password
        </p>
        <input
          type="password"
          placeholder="Current password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
        />
        <input
          type="password"
          placeholder="New password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
        />
        <input
          type="password"
          placeholder="Confirm new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
        />
        {passwordError && <p role="alert" className="font-sans text-xs text-rust-600">{passwordError}</p>}
        <button
          type="submit"
          disabled={passwordSaving}
          className="rounded-lg bg-ink-900 px-4 py-2 font-sans text-xs font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {passwordSaved ? 'Saved!' : passwordSaving ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </section>
  );
}