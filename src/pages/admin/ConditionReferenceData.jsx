// src/pages/admin/ConditionReferenceData.jsx
//
// Lets Admin edit the reference text shown for each of the app's three
// fixed conditions (mature cataract, conjunctivitis, scleral icterus).
// There is deliberately NO "add condition" button — the three-condition
// scope is fixed by the AI model, so this screen only edits existing
// docs, never creates or deletes them.
//
// Matches your manuscript's Condition entity (Table 9, p.81): cond_id,
// cond_name, cond_description. One doc per condition, doc ID matching
// the values your Android app writes to screenings.scr_condition.
//
// cond_recommendation isn't in your Data Dictionary's table itself, but
// the table's own description text mentions "general care
// recommendations" — this looks like a row your table is missing
// rather than a feature to leave out. Worth adding it to your data
// dictionary table for consistency.
//
// Dropped: I originally added a cond_urgencyLevel field here, but it
// doesn't correspond to anything in your manuscript, and it risked
// confusing readers against the real per-scan urgency
// (screenings.scr_urgencyLevel), which is what actually matters for a
// given user. Removed.

import { useEffect, useState } from 'react';
import { collection, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';

export default function ConditionReferenceData() {
  const [conditions, setConditions] = useState([]);
  const [drafts, setDrafts] = useState({}); // id -> edited field values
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
        // Seed drafts for any condition we don't already have local edits for,
        // so typing in one field doesn't get clobbered by live updates to another.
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
        setError('Could not load condition reference data.');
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
      setError('Could not save that condition. Try again.');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Condition reference data</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Edit the description and guidance shown for each condition. The
        three conditions themselves are fixed by the AI model — this
        only edits the text, not the list.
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
            No condition documents found yet. Create the three condition
            docs in Firestore first — see the setup notes.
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
                      Display name
                    </label>
                    <input
                      type="text"
                      value={draft.cond_name}
                      onChange={(e) => handleFieldChange(c.id, 'cond_name', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                    />
                  </div>

                  <div>
                    <label className="block font-sans text-xs font-medium text-ink-900">
                      Description
                    </label>
                    <textarea
                      value={draft.cond_description}
                      onChange={(e) => handleFieldChange(c.id, 'cond_description', e.target.value)}
                      rows={2}
                      className="mt-1 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                    />
                  </div>

                  <div>
                    <label className="block font-sans text-xs font-medium text-ink-900">
                      Recommendation shown to the user
                    </label>
                    <textarea
                      value={draft.cond_recommendation}
                      onChange={(e) => handleFieldChange(c.id, 'cond_recommendation', e.target.value)}
                      rows={2}
                      className="mt-1 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                    />
                  </div>
                </div>

                <button
                  onClick={() => handleSave(c.id)}
                  disabled={savingId === c.id}
                  className="mt-4 rounded-lg bg-ink-900 px-4 py-2 font-sans text-xs font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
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
