import { downloadCsv } from '../../utils/csv';
import { last12Months, monthKey } from '../../utils/months';
import { btn, btnSmall, card, empty, table, text } from '../../components/ui';

function peso(n) {
  return `₱${(n ?? 0).toLocaleString('en-PH')}`;
}

export default function PaymentInsights({ payments, clinics, onClose }) {
  const months = last12Months();
  const valid = new Set(months.map((m) => m.key));

  const nameById = {};
  clinics.forEach((c) => {
    nameById[c.id] = c.clin_name;
  });
  const nameOf = (id) => nameById[id] ?? 'Removed or suspended clinic';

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
    const rows = [['Clinic', 'Month', 'Visits paid', 'Amount (PHP)']];
    clinicRows.forEach((c) => {
      months.forEach((m) => {
        const cell = c.byMonth[m.key];
        if (cell) rows.push([c.name, m.label, cell.count, cell.amount]);
      });
    });
    rows.push(['Total', '', clinicRows.reduce((s, c) => s + c.count, 0), total]);
    downloadCsv('aeye-fees-last-12-months.csv', rows);
  }

  return (
    <section className={`mt-6 ${card}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className={text.sectionTitle}>Fees collected in the last 12 months</h3>
          <p className={`mt-1 ${text.sub}`}>
            Checked payments only, by clinic. Total: <strong className="font-semibold text-ink tabular-nums">{peso(total)}</strong>
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={handleDownload} className={`${btn.secondary} ${btnSmall}`}>
            Download CSV
          </button>
          <button onClick={onClose} className={`${btn.plain} ${btnSmall}`}>
            Close
          </button>
        </div>
      </div>

      <p className={`mt-5 ${text.headline}`}>Fees collected each month</p>
      <div className="mt-4 flex h-44 items-end gap-1.5" role="img" aria-label="Fees collected each month. The amounts are shown above each bar.">
        {months.map((m) => (
          <div key={m.key} className="flex h-full flex-1 flex-col items-center justify-end">
            <span className="font-sans text-xs tabular-nums text-ink-2">{monthTotals[m.key] ? peso(monthTotals[m.key]) : ''}</span>
            <div
              className="aeye-grow-y w-full rounded-t-lg bg-mint"
              style={{ height: `${(monthTotals[m.key] / maxMonth) * 100}%` }}
              title={`${m.label}: ${peso(monthTotals[m.key])}`}
            />
            <span className="mt-1 font-sans text-xs text-ink-2">{m.short}</span>
          </div>
        ))}
      </div>

      <div className="mt-6">
        {clinicRows.length === 0 ? (
          <p className={empty}>No checked payments in the last 12 months.</p>
        ) : (
          <div className={table.wrap}>
            <table className={`${table.table} min-w-[28rem]`}>
              <thead className={table.head}>
                <tr>
                  <th className={table.th}>Clinic</th>
                  <th className={table.th}>Visits paid</th>
                  <th className={table.th}>Collected</th>
                </tr>
              </thead>
              <tbody>
                {clinicRows.map((c) => (
                  <tr key={c.id} className={table.row}>
                    <td className={table.td}>{c.name}</td>
                    <td className={`${table.td} tabular-nums`}>{c.count}</td>
                    <td className={`${table.td} font-semibold tabular-nums`}>{peso(c.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {outside > 0 && (
        <p className={`mt-3 ${text.caption}`}>
          {outside} older payment record{outside === 1 ? '' : 's'} fall outside the last 12 months and are not shown.
        </p>
      )}
    </section>
  );
}
