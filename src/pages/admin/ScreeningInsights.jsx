import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';
import { downloadCsv } from '../../utils/csv';
import { last12Months, monthKey } from '../../utils/months';

// Field names are tried in order. If your screenings use different names, add them here.
const DATE_FIELDS = ['scr_dateCreated', 'scr_date', 'scr_createdAt', 'createdAt', 'timestamp'];
const CONDITION_FIELDS = ['scr_condition', 'scr_result', 'condition'];

const CONDITIONS = [
  { key: 'cataract', label: 'Cataract', bar: 'bg-amber-500' },
  { key: 'conjunctivitis', label: 'Conjunctivitis', bar: 'bg-ink-500' },
  { key: 'scleral_icterus', label: 'Scleral icterus', bar: 'bg-rust-500' },
  { key: 'healthy', label: 'Healthy', bar: 'bg-sage-500' },
  { key: 'other', label: 'Other / unrecognized', bar: 'bg-slate-400' },
];

function pick(data, fields) {
  for (const f of fields) {
    if (data[f] !== undefined && data[f] !== null) return data[f];
  }
  return undefined;
}

function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function normalizeCondition(value) {
  const v = String(value ?? '').toLowerCase().replace(/[\s-]+/g, '_');
  if (v.includes('cataract')) return 'cataract';
  if (v.includes('conjunctiv')) return 'conjunctivitis';
  if (v.includes('icterus') || v.includes('jaundice')) return 'scleral_icterus';
  if (v.includes('healthy') || v.includes('normal')) return 'healthy';
  return 'other';
}

export default function ScreeningInsights({ onClose }) {
  const [rows, setRows] = useState(null); // only { month, condition }, nothing that identifies a person
  const [notes, setNotes] = useState({ total: 0, noDate: 0, outside: 0 });
  const [error, setError] = useState('');
  const months = last12Months();

  useEffect(() => {
    let cancelled = false;
    const valid = new Set(last12Months().map((m) => m.key));

    getDocs(collection(db, 'screenings'))
      .then((snap) => {
        if (cancelled) return;
        const kept = [];
        let noDate = 0;
        let outside = 0;
        snap.docs.forEach((d) => {
          const data = d.data();
          const date = toDate(pick(data, DATE_FIELDS));
          if (!date) {
            noDate += 1;
            return;
          }
          const key = monthKey(date);
          if (!valid.has(key)) {
            outside += 1;
            return;
          }
          kept.push({ month: key, condition: normalizeCondition(pick(data, CONDITION_FIELDS)) });
        });
        setRows(kept);
        setNotes({ total: snap.size, noDate, outside });
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setError('Could not load screening statistics.');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const monthly = {};
  months.forEach((m) => {
    monthly[m.key] = { total: 0 };
    CONDITIONS.forEach((c) => {
      monthly[m.key][c.key] = 0;
    });
  });
  const totals = { total: 0 };
  CONDITIONS.forEach((c) => {
    totals[c.key] = 0;
  });
  (rows ?? []).forEach((r) => {
    monthly[r.month][r.condition] += 1;
    monthly[r.month].total += 1;
    totals[r.condition] += 1;
    totals.total += 1;
  });
  const maxMonth = Math.max(1, ...months.map((m) => monthly[m.key].total));
  const pct = (n) => (totals.total ? Math.round((n / totals.total) * 1000) / 10 : 0);

  function handleDownload() {
    const header = ['Month', ...CONDITIONS.map((c) => c.label), 'Total'];
    const body = months.map((m) => [
      m.label,
      ...CONDITIONS.map((c) => monthly[m.key][c.key]),
      monthly[m.key].total,
    ]);
    const totalRow = ['Total', ...CONDITIONS.map((c) => totals[c.key]), totals.total];
    const shareRow = ['Share (%)', ...CONDITIONS.map((c) => pct(totals[c.key])), totals.total ? 100 : 0];
    downloadCsv('aeye-screenings-last-12-months.csv', [header, ...body, totalRow, shareRow]);
  }

  return (
    <div className="mt-5 rounded-lg border border-paper-300 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-base text-ink-900">Screening results, last 12 months</p>
          <p className="font-sans text-xs text-slate-600">
            Anonymized counts only. No user details or scan photos are shown.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleDownload}
            disabled={!rows}
            className="rounded-lg bg-ink-900 px-3 py-1.5 font-sans text-xs font-semibold text-paper-100 transition hover:bg-ink-700 disabled:opacity-50"
          >
            Download CSV
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-paper-300 px-3 py-1.5 font-sans text-xs font-medium text-ink-900 hover:bg-paper-100"
          >
            Close
          </button>
        </div>
      </div>

      {error && <p role="alert" className="mt-3 font-sans text-sm text-rust-600">{error}</p>}
      {!rows && !error && <p className="mt-3 font-sans text-sm text-slate-600">Loading…</p>}

      {rows && (
        <>
          {notes.noDate > 0 && (
            <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 font-sans text-xs text-amber-600">
              {notes.noDate} of {notes.total} screenings have no date the portal could read, so they are not
              included. If this is every screening, the date field has a different name than the portal expects.
            </p>
          )}

          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <div>
              <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
                Summary ({totals.total} screening{totals.total === 1 ? '' : 's'})
              </p>
              <div className="mt-3 space-y-3">
                {CONDITIONS.map((c) => (
                  <div key={c.key}>
                    <div className="flex justify-between font-sans text-xs text-ink-900">
                      <span>{c.label}</span>
                      <span>
                        {totals[c.key]} · {pct(totals[c.key])}%
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 rounded-full bg-paper-200">
                      <div
                        className={`h-2.5 rounded-full ${c.bar}`}
                        style={{ width: `${pct(totals[c.key])}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
                Screenings per month
              </p>
              <div className="mt-3 flex h-40 items-end gap-1.5">
                {months.map((m) => {
                  const mm = monthly[m.key];
                  return (
                    <div key={m.key} className="flex h-full flex-1 flex-col items-center justify-end">
                      <span className="font-sans text-[10px] text-slate-600">{mm.total || ''}</span>
                      <div
                        className="flex w-full flex-col-reverse overflow-hidden rounded-t"
                        style={{ height: `${(mm.total / maxMonth) * 100}%` }}
                        title={`${m.label}: ${mm.total}`}
                      >
                        {CONDITIONS.map((c) =>
                          mm[c.key] ? (
                            <div
                              key={c.key}
                              className={c.bar}
                              style={{ height: `${(mm[c.key] / mm.total) * 100}%` }}
                            />
                          ) : null
                        )}
                      </div>
                      <span className="mt-1 font-sans text-[10px] text-slate-400">{m.short}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
                {CONDITIONS.map((c) => (
                  <span key={c.key} className="flex items-center gap-1 font-sans text-[10px] text-slate-600">
                    <span className={`inline-block h-2 w-2 rounded-sm ${c.bar}`} />
                    {c.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left font-sans text-xs text-ink-900">
              <thead>
                <tr className="border-b border-paper-300 text-slate-600">
                  <th className="py-2 pr-3 font-semibold">Month</th>
                  {CONDITIONS.map((c) => (
                    <th key={c.key} className="py-2 pr-3 font-semibold">{c.label}</th>
                  ))}
                  <th className="py-2 font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.key} className="border-b border-paper-200">
                    <td className="py-1.5 pr-3">{m.label}</td>
                    {CONDITIONS.map((c) => (
                      <td key={c.key} className="py-1.5 pr-3">{monthly[m.key][c.key]}</td>
                    ))}
                    <td className="py-1.5 font-semibold">{monthly[m.key].total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {notes.outside > 0 && (
            <p className="mt-3 font-sans text-xs text-slate-400">
              {notes.outside} older screening{notes.outside === 1 ? '' : 's'} fall outside the last 12 months and are not shown.
            </p>
          )}
        </>
      )}
    </div>
  );
}