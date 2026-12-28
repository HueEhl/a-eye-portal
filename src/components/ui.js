// Shared Tailwind class strings so the same kind of control looks the same on every page.
// Styling only: no behavior lives here. Colors come from the tokens in index.css (see DESIGN.md).

// Focus ring on every interactive element: primary at 45% with a 2px white gap
const focusRing =
  'focus:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45 focus-visible:ring-offset-2 focus-visible:ring-offset-white';

// Shrinks a little while pressed
const press = 'transition duration-[120ms] active:scale-[0.97] motion-reduce:active:scale-100';

const btnBase =
  `inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2 font-sans text-[0.9375rem] font-semibold ${press} ${focusRing} ` +
  'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100';

export const btn = {
  // Main action of a card or form
  primary: `${btnBase} bg-primary text-white hover:bg-primary-dark`,
  // Neutral action (Edit, Cancel, View, Close)
  secondary: `${btnBase} border border-hairline bg-glass text-ink hover:bg-surface-tint`,
  // Positive decision (Approve, Mark as paid, Patient came, Bring back)
  approve: `${btnBase} border border-mint/40 bg-mint-tint text-mint-text hover:bg-mint/20`,
  // Destructive or blocking decision (Don't approve, Suspend, Delete)
  danger: `${btnBase} border border-urgent/40 bg-urgent-tint text-urgent-text hover:bg-urgent/15`,
  // Destructive but secondary (Remove, Delete in rows), quiet until hovered
  dangerQuiet: `${btnBase} border border-transparent text-urgent-text hover:border-urgent/30 hover:bg-urgent-tint`,
  // The one bright call to action in the portal (paying to be featured)
  sunshine: `${btnBase} bg-sunshine text-ink hover:brightness-95`,
  // Main button inside a dialog: soft green pill
  dialog: `${btnBase} bg-surface-tint text-ink hover:bg-hairline`,
  // Other button inside a dialog: plain text
  plain: `${btnBase} text-ink-2 hover:text-ink hover:underline`,
};

// Add after a btn.* class for the smaller buttons inside table rows (36px; stays 44px on touch screens)
export const btnSmall = 'min-h-9! px-4! text-sm! [@media(pointer:coarse)]:min-h-11!';

// Text links in the brand green
export const link = `rounded font-semibold text-primary underline underline-offset-2 hover:text-primary-dark ${focusRing}`;

export const input =
  'min-h-11 w-full rounded-2xl border border-hairline bg-white px-4 py-2.5 font-sans text-base text-ink outline-none ' +
  'placeholder:text-ink-3 transition focus:border-primary focus:ring-[3px] focus:ring-primary/25 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-tint disabled:text-ink-2 read-only:bg-surface-tint/60';

export const label = 'mb-1.5 block font-sans text-sm font-medium text-ink';

// Helper text under a field, and an error message under a field
export const helpText = 'mt-1.5 font-sans text-sm text-ink-2';
export const errorText = 'mt-1.5 font-sans text-sm font-medium text-urgent-text';

// The glass panel every page sits in
export const card = 'rounded-3xl border border-hairline bg-glass p-4 sm:p-6';

// Filter pills in a row that scrolls sideways on phones, with no visible scrollbar
export const tabList =
  'mt-5 flex gap-2 overflow-x-auto overflow-y-hidden pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
export function tab(active) {
  return (
    `inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 font-sans text-[0.9375rem] font-semibold ${press} ${focusRing} ` +
    (active
      ? 'border-primary-dark bg-primary-dark text-white'
      : 'border-hairline bg-glass text-ink hover:bg-surface-tint')
  );
}
// The small count after a pill's label ("Waiting 3")
export function tabCount(active) {
  return (
    'inline-flex min-w-6 items-center justify-center rounded-full px-1.5 text-sm font-semibold tabular-nums ' +
    (active ? 'bg-white/20 text-white' : 'bg-surface-tint text-ink-2')
  );
}

// Status badges: tint fill, accent text, soft accent edge. Always has words, never color alone.
const BADGE_KINDS = {
  sunshine: 'border-sunshine/40 bg-sunshine-tint text-sunshine-text',
  sky: 'border-sky/40 bg-sky-tint text-sky-text',
  lilac: 'border-lilac/40 bg-lilac-tint text-lilac-text',
  mint: 'border-mint/40 bg-mint-tint text-mint-text',
  neutral: 'border-hairline bg-white text-ink-2',
  urgent: 'border-urgent/40 bg-urgent-tint text-urgent-text',
  semi: 'border-semi/40 bg-semi-tint text-semi-text',
  routine: 'border-routine/30 bg-routine-tint text-routine-text',
};
export function badge(kind = 'neutral') {
  return (
    'inline-flex min-h-7 w-fit items-center whitespace-nowrap rounded-full border px-3 font-sans text-sm font-semibold ' +
    (BADGE_KINDS[kind] ?? BADGE_KINDS.neutral)
  );
}

// Color tiles: tint fill, accent edge, and a solid accent circle peeking in at the top-right.
// Put the tile's title in text.tileTitle so it never runs under the circle.
const tileBase =
  'relative min-h-28 overflow-hidden rounded-3xl border p-5 text-left ' +
  "after:pointer-events-none after:absolute after:-right-3.5 after:-top-3.5 after:size-10 after:rounded-full after:content-['']";
export const tile = {
  sunshine: `${tileBase} border-sunshine/40 bg-sunshine-tint after:bg-sunshine`,
  sky: `${tileBase} border-sky/40 bg-sky-tint after:bg-sky`,
  lilac: `${tileBase} border-lilac/40 bg-lilac-tint after:bg-lilac`,
  mint: `${tileBase} border-mint/40 bg-mint-tint after:bg-mint`,
};
// Add to a tile that is a button (it filters the list below)
export const tileButton = `cursor-pointer hover:-translate-y-0.5 ${press} ${focusRing}`;

// Deep green welcome panel with soft colored circles (circles are drawn by .aeye-hero in index.css)
export const hero = 'aeye-hero relative overflow-hidden rounded-[28px] p-6 text-white sm:p-8';

// Text styles (DESIGN.md section 3)
export const text = {
  hero: 'font-sans text-[1.875rem] font-bold leading-tight sm:text-[2.5rem]',
  pageTitle: 'font-sans text-2xl font-bold leading-tight text-ink sm:text-[1.75rem]',
  sectionTitle: 'font-sans text-lg font-bold leading-tight text-ink sm:text-xl',
  headline: 'font-sans text-[1.0625rem] font-semibold leading-snug text-ink',
  tileTitle: 'pr-8 font-sans text-[1.0625rem] font-semibold leading-snug',
  stat: 'font-sans text-[1.75rem] font-bold leading-none tabular-nums text-ink sm:text-[2rem]',
  body: 'font-sans text-base leading-normal text-ink',
  sub: 'font-sans text-[0.9375rem] leading-normal text-ink-2',
  caption: 'font-sans text-sm font-medium text-ink-2',
};

// Banners at the top of a card or page
export const banner = {
  success: 'rounded-2xl border border-mint/40 bg-mint-tint px-4 py-3 font-sans text-[0.9375rem] text-mint-text',
  error: 'rounded-2xl border border-urgent/40 bg-urgent-tint px-4 py-3 font-sans text-[0.9375rem] text-urgent-text',
  attention: 'rounded-2xl border border-sunshine/40 bg-sunshine-tint px-4 py-3 font-sans text-[0.9375rem] text-sunshine-text',
  reminder: 'rounded-2xl border border-semi/40 bg-semi-tint px-4 py-3 font-sans text-[0.9375rem] text-semi-text',
  info: 'rounded-2xl border border-sky/40 bg-sky-tint px-4 py-3 font-sans text-[0.9375rem] text-sky-text',
};

// Full-width banners above a page (profile incomplete, payment reminder)
export const pageBanner = {
  attention: 'mb-6 rounded-3xl border border-sunshine/40 bg-sunshine-tint px-5 py-4 font-sans text-[0.9375rem] text-sunshine-text',
  reminder: 'mb-6 rounded-3xl border border-semi/40 bg-semi-tint px-5 py-4 font-sans text-[0.9375rem] text-semi-text',
};

// Empty state: mint tile with one friendly sentence. No icon.
export const empty =
  'rounded-3xl border border-mint/40 bg-mint-tint px-6 py-8 text-center font-sans text-base text-mint-text';

// Data tables (768px and wider). On phones, pages show rows as cards instead.
export const table = {
  wrap: 'overflow-x-auto rounded-3xl border border-hairline bg-glass',
  table: 'w-full border-collapse text-left',
  head: 'bg-surface-tint',
  th: 'px-4 py-3 font-sans text-sm font-medium text-ink-2',
  row: 'border-t border-separator transition-colors hover:bg-surface-tint/50',
  td: 'h-14 px-4 py-2 font-sans text-base text-ink',
};

// 6px colored bar on the left of a row, in the row's status color
const ROW_BARS = {
  sunshine: 'border-l-[6px] border-l-sunshine',
  sky: 'border-l-[6px] border-l-sky',
  lilac: 'border-l-[6px] border-l-lilac',
  mint: 'border-l-[6px] border-l-mint',
  neutral: 'border-l-[6px] border-l-hairline',
  urgent: 'border-l-[6px] border-l-urgent',
  semi: 'border-l-[6px] border-l-semi',
  routine: 'border-l-[6px] border-l-routine',
};
export function rowBar(kind = 'neutral') {
  return ROW_BARS[kind] ?? ROW_BARS.neutral;
}

// Dialogs and the document viewer
export const dialog = {
  overlay: 'fixed inset-0 z-50 flex items-center justify-center bg-camera/55 p-4 backdrop-blur-[4px]',
  panel: 'w-full max-w-[480px] rounded-[28px] bg-glass-strong p-6 shadow-glass',
  wide: 'w-full max-w-[720px] rounded-[28px] bg-glass-strong p-6 shadow-glass',
  viewer: 'fixed inset-0 z-50 flex flex-col items-center justify-center bg-camera/92 p-4 text-white',
};
