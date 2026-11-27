// Shared Tailwind class strings so the same kind of control looks the same on every page.
// Styling only: no behavior lives here.

const btnBase =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 font-sans text-xs font-semibold transition ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-500/40 focus-visible:ring-offset-1 ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

export const btn = {
  // Main action of a card or form
  primary: `${btnBase} bg-ink-900 text-paper-100 hover:bg-ink-700`,
  // Neutral action (Edit, Cancel, View, Close)
  secondary: `${btnBase} border border-paper-300 bg-white text-ink-900 hover:bg-paper-100`,
  // Positive decision (Approve, Verify, Completed, Restore)
  approve: `${btnBase} border border-sage-500/40 bg-sage-500/10 text-sage-600 hover:bg-sage-500/20`,
  // Negative decision (Reject, Deactivate, No-show, Cancel listing)
  danger: `${btnBase} border border-rust-500/40 bg-rust-500/10 text-rust-600 hover:bg-rust-500/20`,
  // Destructive but secondary (Delete, Remove), kept quiet until hovered
  dangerQuiet: `${btnBase} border border-transparent text-rust-600 hover:border-rust-500/30 hover:bg-rust-500/10`,
};

export const input =
  'w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none ' +
  'focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20';

export const label = 'block font-sans text-xs font-medium text-ink-900';

// The white panel every page sits in
export const card = 'rounded-xl border border-paper-300 bg-white p-6 shadow-sm';

// Tabs: swipe sideways on narrow screens, with no visible scrollbar.
// The grey line is an inset shadow (not a border) so nothing overflows vertically.
export const tabList =
  'mt-5 flex gap-1 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-paper-300)] ' +
  '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
export function tab(active) {
  return (
    'shrink-0 whitespace-nowrap border-b-2 px-3.5 py-2 font-sans text-sm font-medium transition ' +
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink-500/40 ' +
    (active ? 'border-ink-900 text-ink-900' : 'border-transparent text-slate-400 hover:text-ink-900')
  );
}
