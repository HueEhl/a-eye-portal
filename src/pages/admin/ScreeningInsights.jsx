import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';
import { downloadCsv } from '../../utils/csv';
import { last12Months, monthKey } from '../../utils/months';
import { banner, btn, btnSmall, card, table, text } from '../../components/ui';
import { SkeletonRows } from '../../components/Skeleton';

// Field names are tried in order. If your screenings use different names, add them here.
const DATE_FIELDS = ['scr_dateCreated', 'scr_date', 'scr_createdAt', 'createdAt', 'timestamp'];
const CONDITION_FIELDS = ['scr_condition', 'scr_result', 'condition'];

const CONDITIONS = [
  // Same condition colors as the app: cataract sky, conjunctivitis lilac, icterus sunshine, healthy mint
  { key: 'cataract', label: 'Cataract (cloudy lens)', bar: 'bg-sky' },
  { key: 'conjunctivitis', label: 'Conjunctivitis (sore eyes)', bar: 'bg-lilac' },
  { key: 'scleral_icterus', label: 'Scleral icterus (yellow eyes)', bar: 'bg-sunshine' },
  { key: 'healthy', label: 'Healthy', bar: 'bg-mint' },
  { key: 'other', label: 'Other or unclear', bar: 'bg-ink-3' },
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
        if (!cancelled) setError('We couldn’t load the eye check totals. Please try again.');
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
    const shareRow = ['Percent (%)', ...CONDITIONS.map((c) => pct(totals[c.key])), totals.total ? 100 : 0];
    downloadCsv('aeye-eye-checks-last-12-months.csv', [header, ...body, totalRow, shareRow]);
  }

  return (
    <section className={`mt-6 ${card}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className={text.sectionTitle}>Eye check results in the last 12 months</h3>
          <p className={`mt-1 ${text.sub}`}>
            Totals only. No names, personal details, or eye photos are shown.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={handleDownload} disabled={!rows} className={`${btn.secondary} ${btnSmall}`}>
            Download CSV
          </button>
          <button onClick={onClose} className={`${btn.plain} ${btnSmall}`}>
            Close
          </button>
        </div>
      </div>

      {error && <p role="alert" className={`mt-4 ${banner.error}`}>{error}</p>}
      {!rows && !error && <div className="mt-4"><SkeletonRows count={2} /></div>}

      {rows && (
        <>
          {notes.noDate > 0 && (
            <p className={`mt-4 ${banner.attention}`}>
              {notes.noDate} of {notes.total} eye checks have no date the portal could read, so they are not
              included. If this is every eye check, the date field has a different name than the portal expects.
            </p>
          )}

          <div className="mt-5 grid gap-8 lg:grid-cols-2">
            <div>
              <p className={text.headline}>
                Summary <span className="font-normal text-ink-2">({totals.total} eye check{totals.total === 1 ? '' : 's'})</span>
              </p>
              <div className="mt-4 space-y-4">
                {CONDITIONS.map((c) => (
                  <div key={c.key}>
                    <div className="flex justify-between gap-3 font-sans text-sm text-ink">
                      <span>{c.label}</span>
                      <span className="tabular-nums font-semibold">
                        {totals[c.key]} · {pct(totals[c.key])}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-surface-tint">
                      <div className={`aeye-grow-x h-3 rounded-full ${c.bar}`} style={{ width: `${pct(totals[c.key])}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className={text.headline}>Eye checks each month</p>
              <div className="mt-4 flex h-48 items-end gap-1.5" role="img" aria-label="Eye checks each month. The numbers are in the table below.">
                {months.map((m) => {
                  const mm = monthly[m.key];
                  return (
                    <div key={m.key} className="flex h-full flex-1 flex-col items-center justify-end">
                      <span className="font-sans text-xs tabular-nums text-ink-2">{mm.total || ''}</span>
                      <div
                        className="aeye-grow-y flex w-full flex-col-reverse overflow-hidden rounded-t-lg"
                        style={{ height: `${(mm.total / maxMonth) * 100}%` }}
                        title={`${m.label}: ${mm.total}`}
                      >
                        {CONDITIONS.map((c) =>
                          mm[c.key] ? (
                            <div key={c.key} className={c.bar} style={{ height: `${(mm[c.key] / mm.total) * 100}%` }} />
                          ) : null
                        )}
                      </div>
                      <span className="mt-1 font-sans text-xs text-ink-2">{m.short}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5">
                {CONDITIONS.map((c) => (
                  <span key={c.key} className="flex items-center gap-1.5 font-sans text-sm text-ink">
                    <span aria-hidden="true" className={`inline-block size-2.5 rounded-full ${c.bar}`} />
                    {c.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className={`mt-6 ${table.wrap}`}>
            <table className={`${table.table} min-w-[40rem]`}>
              <thead className={table.head}>
                <tr>
                  <th className={table.th}>Month</th>
                  {CONDITIONS.map((c) => (
                    <th key={c.key} className={table.th}>{c.label}</th>
                  ))}
                  <th className={table.th}>Total</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.key} className={table.row}>
                    <td className={table.td}>{m.label}</td>
                    {CONDITIONS.map((c) => (
                      <td key={c.key} className={`${table.td} tabular-nums`}>{monthly[m.key][c.key]}</td>
                    ))}
                    <td className={`${table.td} font-semibold tabular-nums`}>{monthly[m.key].total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {notes.outside > 0 && (
            <p className={`mt-3 ${text.caption}`}>
              {notes.outside} older eye check{notes.outside === 1 ? '' : 's'} fall outside the last 12 months and are not shown.
            </p>
          )}
        </>
      )}
    </section>
  );
}
