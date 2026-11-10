import { downloadCsv } from '../../utils/csv';
import { last12Months, monthKey } from '../../utils/months';

export default function PaymentInsights({ payments, clinics, onClose }) {
  const months = last12Months();
  const valid = new Set(months.map((m) => m.key));

  const nameById = {};
  clinics.forEach((c) => {
    nameById[c.id] = c.clin_name;
  });
  const nameOf = (id) => nameById[id] ?? 'Removed or inactive clinic';

  const monthTotals = {};
  months.forEach((m) => {
    monthTotals[m.key] = 0;
  });
  const perClinic = {};
  let outside = 0;

  payments.forEach((p) => {
    const date = p.pay_date?.toDate ? p.pay_date.toDate() : null;
    if (!date) return;
    const key = monthKey(date);
    if (!valid.has(key)) {
      outside += 1;
      return;
    }
    const amt = p.pay_amt ?? 0;
    monthTotals[key] += amt;
    if (!perClinic[p.clin_id]) perClinic[p.clin_id] = { amount: 0, count: 0, byMonth: {} };
    const c = perClinic[p.clin_id];
    c.amount += amt;
    c.count += 1;
    if (!c.byMonth[key]) c.byMonth[key] = { amount: 0, count: 0 };
    c.byMonth[key].amount += amt;
    c.byMonth[key].count += 1;
  });

  const clinicRows = Object.entries(perClinic)
    .map(([id, v]) => ({ id, name: nameOf(id), ...v }))
    .sort((a, b) => b.amount - a.amount);
  const total = months.reduce((sum, m) => sum + monthTotals[m.key], 0);
  const maxMonth = Math.max(1, ...months.map((m) => monthTotals[m.key]));

  function handleDownload() {
    const rows = [['Clinic', 'Month', 'Appointments paid', 'Amount (PHP)']];
    clinicRows.forEach((c) => {
      months.forEach((m) => {
        const cell = c.byMonth[m.key];
        if (cell) rows.push([c.name, m.label, cell.count, cell.amount]);
      });
    });
    rows.push(['Total', '', clinicRows.reduce((s, c) => s + c.count, 0), total]);
    downloadCsv('aeye-commission-last-12-months.csv', rows);
  }

  return (
    <div className="mt-5 rounded-lg border border-paper-300 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-base text-ink-900">Commission collected, last 12 months</p>
          <p className="font-sans text-xs text-slate-600">
            Verified payments only, by clinic. Total: ₱{total}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleDownload}
            className="rounded-lg bg-ink-900 px-3 py-1.5 font-sans text-xs font-semibold text-paper-100 transition hover:bg-ink-700"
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

      <p className="mt-4 font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
        Collected per month (₱)
      </p>
      <div className="mt-3 flex h-36 items-end gap-1.5">
        {months.map((m) => (
          <div key={m.key} className="flex h-full flex-1 flex-col items-center justify-end">
            <span className="font-sans text-[10px] text-slate-600">{monthTotals[m.key] || ''}</span>
            <div
              className="w-full rounded-t bg-sage-500"
              style={{ height: `${(monthTotals[m.key] / maxMonth) * 100}%` }}
              title={`${m.label}: ₱${monthTotals[m.key]}`}
            />
            <span className="mt-1 font-sans text-[10px] text-slate-400">{m.short}</span>
          </div>
        ))}
      </div>

      <div className="mt-5 overflow-x-auto">
        {clinicRows.length === 0 ? (
          <p className="font-sans text-sm text-slate-600">No verified payments in the last 12 months.</p>
        ) : (
          <table className="w-full min-w-[28rem] text-left font-sans text-xs text-ink-900">
            <thead>
              <tr className="border-b border-paper-300 text-slate-600">
                <th className="py-2 pr-3 font-semibold">Clinic</th>
                <th className="py-2 pr-3 font-semibold">Appointments paid</th>
                <th className="py-2 font-semibold">Collected</th>
              </tr>
            </thead>
            <tbody>
              {clinicRows.map((c) => (
                <tr key={c.id} className="border-b border-paper-200">
                  <td className="py-1.5 pr-3">{c.name}</td>
                  <td className="py-1.5 pr-3">{c.count}</td>
                  <td className="py-1.5 font-semibold">₱{c.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {outside > 0 && (
        <p className="mt-3 font-sans text-xs text-slate-400">
          {outside} older payment record{outside === 1 ? '' : 's'} fall outside the last 12 months and are not shown.
        </p>
      )}
    </div>
  );
}