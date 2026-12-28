import { useEffect, useState } from 'react';
import { collection, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { useAuth } from '../../context/AuthContext';
import { banner, btn, card, dialog, empty, input, label, text, tile } from '../../components/ui';
import PageTitle from '../../components/PageTitle';
import { SkeletonTiles } from '../../components/Skeleton';
import { useToast } from '../../components/toastContext';

// Same condition colors as the app: healthy mint, cataract sky, conjunctivitis lilac, icterus sunshine
function conditionKind(id) {
  const v = String(id ?? '').toLowerCase();
  if (v.includes('cataract')) return { tile: tile.sky, text: 'text-sky-text' };
  if (v.includes('conjunctiv')) return { tile: tile.lilac, text: 'text-lilac-text' };
  if (v.includes('icterus') || v.includes('jaundice')) return { tile: tile.sunshine, text: 'text-sunshine-text' };
  if (v.includes('healthy') || v.includes('normal')) return { tile: tile.mint, text: 'text-mint-text' };
  return { tile: `${card} relative min-h-28`, text: 'text-ink' };
}

function ConditionEditor() {
  const [conditions, setConditions] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const showToast = useToast();

  // Esc closes the edit window
  useEffect(() => {
    if (!editingId) return;
    const onKey = (e) => e.key === 'Escape' && setEditingId(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingId]);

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

  function openEditor(c) {
    setError('');
    setDrafts((prev) => ({
      ...prev,
      [c.id]: {
        cond_name: c.cond_name ?? '',
        cond_description: c.cond_description ?? '',
        cond_recommendation: c.cond_recommendation ?? '',
      },
    }));
    setEditingId(c.id);
  }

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
      setEditingId(null);
      showToast('Changes saved');
    } catch (err) {
      console.error(err);
      setError('We couldn’t save that. Please try again.');
    } finally {
      setSavingId(null);
    }
  }

  const editing = conditions.find((c) => c.id === editingId);
  const draft = editing ? drafts[editing.id] ?? {} : null;

  return (
    <div>
      <PageTitle
        title="Eye condition info"
        description="Change the text patients see for each eye condition. You can only change the words here. The three conditions are set by the AI, so you can't add or remove any."
      />

      {error && !editing && (
        <p role="alert" className={`mb-4 ${banner.error}`}>
          {error}
        </p>
      )}

      {loading ? (
        <SkeletonTiles count={3} />
      ) : conditions.length === 0 ? (
        <p className={empty}>
          No eye conditions found yet. The three conditions need to be
          added in Firestore first (see the setup notes).
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {conditions.map((c, i) => {
            const kind = conditionKind(c.id);
            return (
              <div key={c.id} style={{ '--i': i }} className={`aeye-rise flex flex-col ${kind.tile}`}>
                <h3 className={`${kind.text} ${text.tileTitle} text-lg font-bold`}>{c.cond_name || c.id}</h3>
                {c.cond_description && <p className={`mt-2 ${text.body}`}>{c.cond_description}</p>}
                {c.cond_recommendation && (
                  <p className={`mt-2 ${text.sub}`}>
                    <strong className="font-semibold text-ink">What to do:</strong> {c.cond_recommendation}
                  </p>
                )}
                <div className="mt-auto pt-4">
                  <button type="button" onClick={() => openEditor(c)} className={btn.secondary}>
                    Edit
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <div className={dialog.overlay} onClick={() => setEditingId(null)}>
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-condition-title"
            className={`aeye-pop max-h-[90vh] overflow-y-auto ${dialog.wide}`}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              handleSave(editing.id);
            }}
          >
            <h3 id="edit-condition-title" className={text.sectionTitle}>
              Edit: {editing.cond_name || editing.id}
            </h3>
            <div className="mt-5 space-y-5">
              <div>
                <label htmlFor="cond_name" className={label}>Name patients see</label>
                <input
                  id="cond_name"
                  type="text"
                  autoFocus
                  value={draft.cond_name}
                  onChange={(e) => handleFieldChange(editing.id, 'cond_name', e.target.value)}
                  className={input}
                />
              </div>
              <div>
                <label htmlFor="cond_description" className={label}>What it is</label>
                <textarea
                  id="cond_description"
                  value={draft.cond_description}
                  onChange={(e) => handleFieldChange(editing.id, 'cond_description', e.target.value)}
                  rows={3}
                  className={input}
                />
              </div>
              <div>
                <label htmlFor="cond_recommendation" className={label}>What the patient should do</label>
                <textarea
                  id="cond_recommendation"
                  value={draft.cond_recommendation}
                  onChange={(e) => handleFieldChange(editing.id, 'cond_recommendation', e.target.value)}
                  rows={3}
                  className={input}
                />
              </div>
            </div>

            {error && (
              <p role="alert" className={`mt-4 ${banner.error}`}>
                {error}
              </p>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setEditingId(null)} className={btn.plain}>
                Cancel
              </button>
              <button type="submit" disabled={savingId === editing.id} className={btn.dialog}>
                {savingId === editing.id ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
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
    <div>
      <PageTitle title="Eye condition info" description="Patients see this text in the app. Please type your password to continue." />
      <form onSubmit={handleUnlock} className={`max-w-md space-y-5 ${card}`} noValidate>
        <div>
          <label htmlFor="conditionsPassword" className={label}>Password</label>
          <input
            id="conditionsPassword"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={input}
          />
        </div>
        {error && <p role="alert" className={banner.error}>{error}</p>}
        <button type="submit" disabled={checking} className={btn.primary}>
          {checking ? 'Checking…' : 'Continue'}
        </button>
      </form>
    </div>
  );
}
