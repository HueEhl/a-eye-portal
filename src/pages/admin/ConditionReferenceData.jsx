import { useEffect, useState } from 'react';
import { collection, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { useAuth } from '../../context/AuthContext';
import { btn, input, label, card } from '../../components/ui';

function ConditionEditor() {
  const [conditions, setConditions] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [savedId, setSavedId] = useState('');

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'conditions'),
      (snapshot) => {
        const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setConditions(rows);
        setDrafts((prev) => {
          const next = { ...prev };
          rows.forEach((c) => {
            if (!next[c.id]) {
                            next[c.id] = {
                cond_name: c.cond_name ?? '',
                cond_description: c.cond_description ?? '',
                cond_recommendation: c.cond_recommendation ?? '',
              };
            }
          });
          return next;
        });
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError('We couldn’t load the eye condition info. Please refresh the page.');
        setLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  function handleFieldChange(id, field, value) {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], [field]: value },
    }));
  }

  async function handleSave(id) {
    setSavingId(id);
    setError('');
    try {
      await updateDoc(doc(db, 'conditions', id), drafts[id]);
      setSavedId(id);
      setTimeout(() => setSavedId(''), 1500);
    } catch (err) {
      console.error(err);
      setError('We couldn’t save that. Please try again.');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className={card}>
      <h3 className="font-display text-lg text-ink-900">Eye condition info</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Change the text patients see for each eye condition. You can only
        change the words here. The three conditions are set by the AI, so
        you can't add or remove any.
      </p>

      {error && (
        <p role="alert" className="mt-4 font-sans text-sm text-rust-600">
          {error}
        </p>
      )}

      <div className="mt-5 space-y-5">
        {loading ? (
          <p className="font-sans text-sm text-slate-600">Loading…</p>
        ) : conditions.length === 0 ? (
          <p className="font-sans text-sm text-slate-600">
            No eye conditions found yet. The three conditions need to be
            added in Firestore first (see the setup notes).
          </p>
        ) : (
          conditions.map((c) => {
            const draft = drafts[c.id] ?? {};
            return (
              <div key={c.id} className="rounded-lg border border-paper-300 p-4">
                <p className="font-sans text-xs uppercase tracking-wide text-amber-600">{c.id}</p>

                <div className="mt-3 space-y-3">
                  <div>
                    <label className="block font-sans text-xs font-medium text-ink-900">
                      Name patients see
                    </label>
                    <input
                      type="text"
                      value={draft.cond_name}
                      onChange={(e) => handleFieldChange(c.id, 'cond_name', e.target.value)}
                      className={`${input} mt-1`}
                    />
                  </div>

                  <div>
                    <label className="block font-sans text-xs font-medium text-ink-900">
                      What it is
                    </label>
                    <textarea
                      value={draft.cond_description}
                      onChange={(e) => handleFieldChange(c.id, 'cond_description', e.target.value)}
                      rows={2}
                      className={`${input} mt-1`}
                    />
                  </div>

                  <div>
                    <label className="block font-sans text-xs font-medium text-ink-900">
                      What the patient should do
                    </label>
                    <textarea
                      value={draft.cond_recommendation}
                      onChange={(e) => handleFieldChange(c.id, 'cond_recommendation', e.target.value)}
                      rows={2}
                      className={`${input} mt-1`}
                    />
                  </div>
                </div>

                <button
                  onClick={() => handleSave(c.id)}
                  disabled={savingId === c.id}
                  className={`${btn.primary} mt-4`}
                >
                  {savedId === c.id ? 'Saved!' : savingId === c.id ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

// Remembered until the page is refreshed or a different admin signs in
let unlockedForUid = null;

// Asks the admin to re-enter their password before showing the condition editor
export default function ConditionReferenceData() {
  const { currentUser } = useAuth();
  const [unlocked, setUnlocked] = useState(unlockedForUid === currentUser?.uid);
  const [password, setPassword] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  if (unlocked) return <ConditionEditor />;

  async function handleUnlock(e) {
    e.preventDefault();
    if (!password) {
      setError('Please type your password.');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const credential = EmailAuthProvider.credential(currentUser.email, password);
      await reauthenticateWithCredential(currentUser, credential);
      unlockedForUid = currentUser.uid;
      setUnlocked(true);
    } catch (err) {
      console.error(err);
      setError(
        err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential'
          ? 'That password is wrong.'
          : 'We couldn’t check your password. Please try again.'
      );
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className={card}>
      <h3 className="font-display text-lg text-ink-900">Eye condition info</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Patients see this text in the app. Please type your password to continue.
      </p>
      <form onSubmit={handleUnlock} className="mt-5 max-w-sm space-y-3" noValidate>
        <div>
          <label htmlFor="conditionsPassword" className={label}>Password</label>
          <input
            id="conditionsPassword"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${input} mt-1`}
          />
        </div>
        {error && <p role="alert" className="font-sans text-xs text-rust-600">{error}</p>}
        <button type="submit" disabled={checking} className={btn.primary}>
          {checking ? 'Checking…' : 'Continue'}
        </button>
      </form>
    </section>
  );
}
