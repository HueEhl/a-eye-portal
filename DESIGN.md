# DESIGN.md — A-Eye Web Portal UI System (Playful v3, web)

The clinic and admin portal gets the same look as the A-Eye Android app (Playful v3): dark green as the identity, four
friendly accents (sunshine, sky, lilac, mint), solid glass cards, pill buttons, and small movement that rewards actions.
The portal is a work tool for clinic staff and A-Eye admins, not for patients, so it is **calmer and denser than the
app**: smaller text, tables where they help, and no confetti on routine work. A few slow "live" touches (moving
gradient, drifting circles, a live-updates dot) keep it from feeling static.

Stack: React 19 + Vite + Tailwind CSS v4 (`@theme` tokens in `src/index.css`), shared class strings in
`src/components/ui.js`, shell in `src/components/DashboardLayout.jsx`.

## 0. Rules for whoever implements this (read first)

- This is a VISUAL system. Do not change Firestore reads or writes, routes, auth, `ProtectedRoute`, billing math or any
  logic. Firestore raw values (`Urgent`, `Semi-Urgent`, `Routine`, `booked`, `pending`, ...) are never renamed; only
  their display labels and colors change.
- All colors, fonts, radii and shadows come from tokens in `src/index.css` (`@theme`). Pages use Tailwind classes made
  from those tokens (`bg-mint-tint`, `text-sky-text`) or the shared strings in `ui.js`. **No hex codes and no
  `[#...]` arbitrary colors in page files.**
- Keep the export names in `ui.js` (`btn.primary`, `btn.secondary`, `btn.approve`, `btn.danger`, `btn.dangerQuiet`,
  `input`, `label`, `card`, `tabList`, `tab`). Pages already import them; restyle them in place and add new ones
  beside them.
- One step at a time (see section 10). After each step, check the page at 375px (phone), 768px (tablet) and 1280px
  (desktop), and at 200% browser zoom.
- **No icons beside titles, in nav items, on stat tiles, banners, status badges or empty states. No emoji anywhere.
  No GIFs.** Color and words carry meaning. The A-Eye logo is the only image in the shell.
- Main text is dark green `#0E4430`, never black.

## 1. Background and surfaces

- **App background** (`body`): the Android gradient, slanted top-left to bottom-right, `#E2F1E8` → `#F3F8F4` →
  `#DDEDE8`, with three faint accent circles partly off-screen: sunshine top-right (18%), sky top-left (15%), lilac
  mid-right (15%). The gradient is fixed to the viewport (`background-attachment: fixed`) and slowly drifts (section 5).
- **Glass card** (`ui.card`): `rgba(255,255,255,0.92)`, 1px `#D2E4DB` edge, 24px radius (`rounded-3xl`), no shadow.
  Padding 24px on desktop and tablet, 16px on phones. Every page sits in one or more glass cards.
- **Strong glass** (dialogs, dropdowns, the phone nav sheet): `rgba(255,255,255,0.95)`, 28px radius, soft emerald
  shadow `0 12px 40px rgba(14,68,48,0.18)`. The only surfaces with a shadow.
- **Color tiles** (`ui.tile.sunshine|sky|lilac|mint`): accent tint fill, 1px accent edge (accent at 40%), 24px radius,
  and a 40px solid accent circle peeking in from the top-right corner (a `::after` pseudo-element, `aria-hidden`
  by being CSS). Titles inside tiles get `pr-8` so they never run under the circle. No shadow.
- **Hero panel** (`ui.hero`): deep green gradient `#0E4430` → `#1B6B4F`, 28px radius, with translucent sunshine (25%),
  sky (20%) and lilac (15%) circles that drift slowly (section 5). White text only. Used for: the Login left panel,
  the Forced Password Change and suspended-account screens, and the welcome strip at the top of the first page of each
  portal (Clinic Profile, Clinic Applications).
- Separators inside cards: 1px `#C6DDD5`.

## 2. Color palette

Tokens go in `@theme` in `src/index.css` (Tailwind v4 makes each `--color-*` a utility: `bg-*`, `text-*`, `border-*`).

| Token | Hex | Use |
| :--- | :--- | :--- |
| `--color-primary` | `#1B6B4F` | Primary buttons, links, focus rings |
| `--color-primary-dark` | `#0E4430` | Hover / pressed primary, selected nav item, selected pill |
| `--color-ink` | `#0E4430` | ALL main text |
| `--color-ink-2` | `#365E4F` | Secondary lines, table headers, dates |
| `--color-ink-3` | `#4D6B5F` | Hints, placeholders, disabled labels |
| `--color-surface-tint` | `#E3EFEA` | Soft green fills: dialog main button, hover on rows and nav |
| `--color-hairline` | `#D2E4DB` | Card edges, input borders |
| `--color-separator` | `#C6DDD5` | Lines inside cards, table row lines |
| `--color-sunshine` / `-text` / `-tint` | `#F2C14E` / `#6E5100` / `#FFF6DC` | Waiting / needs attention, featured, open dates, profile-incomplete banner |
| `--color-sky` / `-text` / `-tint` | `#3A9BB0` / `#1B5F6E` / `#E2F3F6` | Upcoming appointments, appointments stats, info notes |
| `--color-lilac` / `-text` / `-tint` | `#8B7FD1` / `#4F429A` / `#EFEDFB` | Feedback, reviews, cancelled, rejected |
| `--color-mint` / `-text` / `-tint` | `#5CC08F` / `#1A6B45` / `#E4F7EC` | Done / approved / paid, empty states, success messages, live dot, progress |
| `--color-star` | `#8C6A00` | Stars (always followed by the rating word) |

Urgency and destructive (reserved; red and orange are never decorative):

| Token | Bar / edge | Text | Fill | Use |
| :--- | :--- | :--- | :--- | :--- |
| `--color-urgent` | `#D32F2F` | `#B71C1C` | `#FCE8E8` | Urgent results, destructive buttons and their confirm dialogs, form errors |
| `--color-semi` | `#D84315` | `#BF360C` | `#FFF0E6` | Semi-urgent results, the payment reminder banner |
| `--color-routine` | `#0E4430` | `#0E4430` | `#E2F1EB` | Routine results |

### Meaning of each accent (keep it consistent across pages)

- Clinic nav "areas": Appointments = sky, Open dates = sunshine, Get featured = sunshine, Payments = mint,
  Send feedback = lilac (used for page tiles and stat tiles, never as nav item colors).
- Eye conditions (admin charts and condition info): healthy = mint, cataract = sky, conjunctivitis = lilac,
  icterus = sunshine. Same as the app.
- Appointment status: Upcoming = sky, Came = mint, Cancelled = lilac, Did not come = neutral (white fill, ink-2 text,
  hairline edge). Not red: a missed visit is not an emergency.
- Applications and featured requests: Waiting (`pending`) = sunshine, Approved / Verified / Active = mint,
  Rejected = lilac, Suspended (`deactivated`) = neutral with ink text.
- Reviews by rating: 4–5 mint, 3 sunshine, 1–2 lilac.
- Banners: profile incomplete = sunshine; payment reminder = semi-urgent orange; success = mint; error = urgent red.

### Contrast (WCAG AA, same as the app)

- Accent text on its own tint: sunshine 6.9:1, sky 6.3:1, lilac 7.1:1, mint 5.8:1. White on `#1B6B4F` about 6.4:1;
  white on `#0E4430` 11.1:1; ink on solid sunshine 6.6:1.
- Dark green on solid sky (3.4:1) or lilac (3.2:1) is **not allowed** for text. The solid accent hexes are never a text
  color; they are only for circles, bars, chart marks, the live dot and 4px rings.
- Focus ring: 3px `--color-primary` at 45% with a 2px white offset, on every interactive element (`focus-visible`).

## 3. Typography

- Font: **Figtree** (SIL OFL), loaded from Google Fonts (weights 400, 500, 600, 700) in `index.css`, replacing
  Space Grotesk and Inter. `--font-sans: 'Figtree', ui-sans-serif, system-ui, sans-serif;` and drop `--font-display`
  (titles use the same family, bolder).
- Sizes in `rem` so browser zoom and font settings work. **14px is the minimum for meaningful text**; 12px only for
  chart axis labels. Staff read a lot of rows, so the scale is one step smaller than the app.

| Role | Class (`ui.text.*`) | Size desktop / phone | Weight | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Hero | `hero` | 40 / 30px | Bold | Login headline only |
| Page title | `pageTitle` | 28 / 24px | Bold | One per page ("Appointments") |
| Section title | `sectionTitle` | 20 / 18px | Bold | Card headers, dialog titles |
| Headline | `headline` | 17px | SemiBold | Row titles, tile titles, patient / clinic names |
| Stat number | `stat` | 32 / 28px | Bold | Numbers in stat tiles (counts, ₱ amounts) |
| Body | `body` | 16px | Regular | Descriptions, inputs, table cells |
| Button | (in `btn.*`) | 15px | SemiBold | All buttons |
| Subtext | `sub` | 15px | Regular | Secondary lines in rows |
| Caption | `caption` | 14px | Medium | Dates, helper text, table headers, nav portal label |
| Badge | (in `ui.badge`) | 14px | SemiBold | Status and urgency badges, counts |

- No all-caps tracking labels (`uppercase tracking-[0.2em]`): use the caption style in sentence case.
- Line height 1.5 for body, 1.25 for titles. Numbers in tables and stat tiles use `tabular-nums`.

## 4. Controls, spacing, radius

- Spacing: page padding 40px desktop / 24px tablet / 16px phone; 32px between sections; 16px between cards; 12px
  between controls in a row.
- Radius: badge and pill full; input 16px; card and tile 24px; dialog and hero 28px.
- Heights: primary and secondary buttons 44px; small row buttons 36px (tables only, desktop only, 44px on touch
  screens via `@media (pointer: coarse)`); inputs 44px; badges 28px. Touch targets 44px minimum, 8px apart.

### Buttons (`ui.js` `btn.*`, same names)

- `primary`: 44px full pill, `bg-primary`, white label, hover `primary-dark`.
- `secondary`: 44px pill, white glass fill, ink label, 1px hairline edge; hover `surface-tint`.
- `approve`: pill, `mint-tint` fill, `mint-text` label, mint edge at 40%.
- `danger`: pill, `urgent` fill tint, `urgent` text, urgent edge. Only for destructive or blocking decisions
  (Reject, Suspend, Delete).
- `dangerQuiet`: text-only red pill that gets its tint on hover (Remove, Delete in rows).
- New `btn.sunshine`: sunshine fill, ink label. Only one per portal: "Request a featured listing" on Get featured.
- Dialog: main button is a soft green pill (`surface-tint` fill, ink label); the other button is plain text. A
  destructive dialog's main button is `danger`.

### Inputs and forms

- `input`: 44px, 16px radius, white fill, hairline edge, ink text, ink-3 placeholder; focus = primary edge + ring.
- `label`: caption style, ink, 6px above the field. Helper text under the field in ink-2; errors in urgent text with
  the word "Error" or a full sentence, never color alone.
- Selects, date and number inputs share the `input` look. Checkboxes and radios use `accent-color: var(--color-primary)`.
- Password checklist (`PasswordChecklist`): each rule is a row with a small dot (ink-3 → mint when met) and the
  rule text; met rules also say "done" for screen readers. No check-mark icons.

### Tabs and filters

- `tabList` / `tab` become **filter pills** (same exports): pills in a row that scrolls sideways on phones; selected =
  `primary-dark` fill with white text, others = white glass with ink text. A count follows the label
  ("Waiting 3") in a small tint badge.

### Badges

- `ui.badge(kind)`: one pill shape, 28px, tint fill + accent text + 1px accent edge at 40%, always text.
  `urgencyBadgeClass` in `utils/urgency.js` returns the urgency badge; labels stay from `urgencyLabel`.
- Nav count badges ("₱350" on Payments): sunshine tint pill with sunshine text.

### Stat tiles (`ui.tile.*` + `ui.text.stat`)

- Used on Payments (owed, paid this month), Fees and reports (totals), Appointments (upcoming today / this week),
  Clinic applications (waiting count). 2 per row on phones, 3–4 on desktop, 112px minimum height, number on top,
  caption under it. Whole tile is a button only if it filters the list below.

### Lists and tables

- Desktop and tablet (≥768px): data tables in a glass card. Header row in caption style ink-2 on `surface-tint`; rows
  56px, separated by 1px `separator` lines, hover `surface-tint`; the status badge is the last-but-one column, row
  actions the last.
- Phones (<768px): each row becomes a glass card (72px minimum) with the name as headline, status badge top-right,
  details as sub lines and actions in a row at the bottom.
- Appointment rows and history-like rows get a 6px left bar in the status color (solid accent is allowed as a bar).
  Rows with a scan result use the urgency bar color.

### Dialogs and the image viewer

- Overlay: `rgba(6,20,14,0.55)` with a 4px backdrop blur. Dialog: strong glass, 28px radius, 480px max width
  (720px for forms), 24px padding, title in section-title style.
- Document / image viewer (EnrollmentRequests, ClinicDocuments): dark green overlay `#06140E` at 92%, white text, the
  image never tinted; Close is a white secondary pill.

### Empty, loading and error states

- Empty: mint tile, centered, one friendly sentence and an optional secondary button ("No appointments yet. They
  will show up here when patients book."). **No icon.**
- Loading: skeleton blocks (rounded `surface-tint` bars) with a slow shimmer, in the shape of the content, instead of
  "Loading…". Keep a visually hidden "Loading" text for screen readers.
- Errors: red banner with a sentence and, when possible, a "Try again" secondary button.

### Charts (ScreeningInsights, PaymentInsights)

- Bars use the condition colors (solid accents) and grow from 0 on first view (section 5). 8px rounded tops.
- Every chart also shows the numbers (above bars or in a list beside) so color is never the only carrier.
- Axis labels 12px ink-2; legend 14px ink with a 10px color dot per item.

## 5. Movement and the "live" feel

Everything here is CSS (`@keyframes` in `index.css`) or a tiny hook; no animation library, no GIFs, no moving icons.

Ambient (always on, very slow, behind content):
- **Drifting background**: the body gradient's `background-position` moves back and forth over 40s
  (`aeye-drift`, `ease-in-out infinite alternate`). The three accent circles float a few dozen pixels on their own
  25–35s loops. It must be barely noticed: no more than ~5% visible change at any moment.
- **Living hero**: hero panels shift their gradient over 18s and their circles float on 20–30s loops. On Login the
  biggest sunshine circle also "breathes" (scale 1 → 1.06).

Live data (the portal reads Firestore in real time, so show it):
- **Live dot**: on pages that update in real time (Appointments, Clinic applications, Featured clinics, Payments), a
  "Live" caption next to the page title with an 8px mint dot that pulses softly (2.4s ring). Screen readers get
  "Updates live". If the Firestore listener errors, the dot turns ink-3 and the text says "Not updating".
- **New or changed row**: when a row appears or its status changes from a live update, it fades and slides in and its
  background flashes mint tint for 1.2s, then settles.
- **Count-up**: stat tile numbers count up from 0 over 600ms on first load, and tick to the new value when it changes.
- **Nav count badge**: pops (scale 0.85 → 1) when its number changes.

Feedback on actions:
- Press: buttons, pills and tappable tiles scale to 97% while pressed (`active:scale-[0.97]`, 120ms).
- Hover (pointer devices only): tiles and table rows lift by 2px or tint; no hover-only information.
- Lists and table rows fade and slide up one after another on first load and when a filter changes (240ms, 30ms
  stagger, at most the first 12 rows).
- Dialogs pop in from 94% (200ms) and fade out (150ms).
- Success: a mint toast slides in at the bottom-right (bottom-center on phones) with a short sentence ("Date saved",
  "Clinic approved") and leaves after 4s. A small mint/sunshine burst of dots (no confetti rain) only for big moments:
  clinic profile completed for the first time, a payment marked as paid, a featured listing approved.
- Stars (feedback form): the chosen star pops and the rating word appears (Poor, Fair, Good, Very good, Excellent).

Limits:
- No animation that delays a task: interaction motion ≤ 400ms; only ambient loops, the live pulse and the shimmer
  run longer.
- **Reduced motion**: under `@media (prefers-reduced-motion: reduce)` all ambient drift, floating circles, pulses,
  shimmer, count-ups, bursts and row slides are off; content just appears and numbers show their final value. The
  existing global rule in `index.css` stays as a safety net.
- Ambient loops pause when the tab is hidden (`document.visibilityState`) to save battery on tablets and phones.

## 6. Shell and navigation (`DashboardLayout`)

- **Desktop (≥1024px)**: fixed sidebar, 256px, strong glass on the drifting background, 1px hairline on the right.
  Top: logo (32px) + "A-Eye" (section-title style) + portal name in caption ("Clinic portal" / "Admin portal").
  Nav items are 44px pills: ink text, hover `surface-tint`, selected `primary-dark` fill with white text. Disabled
  items (profile incomplete) stay ink-3 at 60% with the existing tooltip, and also a caption under the nav: "Finish
  your clinic profile to open the other pages." Bottom: signed-in email (caption, truncated) and a Log out secondary
  pill.
- **Tablet (768–1023px)**: same sidebar, 224px; page content becomes one column; tables stay tables.
- **Phone (<768px)**: a top bar (logo, "A-Eye", Log out) and the nav as a sideways-scrolling row of pills under it
  (current behaviour, restyled). The selected pill scrolls into view.
- Content: max width 1152px, page title at the top of every page with the live dot where it applies, then banners,
  then cards. Banners (`banner` prop) are full-width tinted cards with 24px radius.

## 7. Page by page

Public
- **Login**: two columns on desktop (hero panel 42% with the breathing circle, form on the right), stacked on phones
  (short hero strip on top). Form in a glass card, primary pill "Log in", links in primary color.
- **Forgot password, Terms, Not found**: one centered glass card on the background. Not found uses the mint empty
  state with a "Go to log in" button.
- **Clinic sign-up request**: keep it one form, split into titled glass cards (About the clinic, Contact, Documents,
  Account); the Submit primary pill is the last item. Success shows the mint burst and "We got your request".

Clinic portal
- **Clinic profile** (+ Your documents): hero welcome strip ("Welcome, Clinic name") then form cards; documents as a
  grid of tiles with the file name and status badge; clicking opens the viewer.
- **Open dates**: add-date form in a card, then dates as a tile grid like the app (sunshine tint, weekday / date /
  "N of M slots left"). Fully booked = outline only with "Fully booked"; passed = neutral at 60% with "Already passed".
- **Appointments**: stat tiles (Upcoming today, This week), filter pills with counts, then table / cards with a
  status bar and badge. Live dot.
- **Get featured**: sunshine tile explaining the listing and price, the one sunshine button, then request history.
- **Payments**: stat tiles (To pay = sunshine, Paid = mint), then the payment list. The reminder banner is
  semi-urgent orange. Live dot.
- **Send feedback**: lilac tile with the star picker and rating word, text area, primary "Send feedback".
- **My account**: password card with the password checklist. Forced password change and the suspended screen use a
  centered hero panel and glass card.

Admin portal
- **Clinic applications**: hero welcome strip, stat tile "Waiting for review", filter pills (Waiting, Approved,
  Rejected, Suspended), table / cards; detail dialog with the document viewer. Approve = `approve`, Reject and Suspend
  = `danger` with a confirm dialog. Live dot.
- **Eye condition info**: one tile per condition in its condition color with the photo (16px radius), name and
  description; Edit opens a form dialog.
- **Fees and reports**: stat tiles for totals, then the two insight sections (eye check results chart, payments) in
  glass cards; CSV export as a secondary pill.
- **Featured clinics**: filter pills, table / cards with sunshine "Waiting" badges. Live dot.

## 8. Wording

- Plain, everyday words, sentence case for titles, nav and buttons ("Open dates", "Clinic applications").
- Buttons say what happens: "Save changes", "Add date", "Approve clinic", "Mark as paid", "Send reminder", "Log out".
- Status labels: Upcoming, Came, Did not come, Cancelled; Waiting for review, Approved, Rejected, Suspended.
- Urgency labels come from `urgencyLabel()` (Visit a clinic soon, Check-up recommended, Routine monitoring).
- Money is shown as `₱1,250` with `tabular-nums`; dates as "Mon, 5 Jan 2026" via `formatDate`.

## 9. Do not

- Do not add icons to nav, tiles, banners, badges or empty states; never use emoji or GIFs.
- Do not use black text; main text is `#0E4430`. Do not use solid accent colors as text, or ink text on solid sky or
  lilac.
- Do not use red or orange decoratively, and keep sunshine from drifting toward orange.
- Do not add shadows to cards or tiles (only dialogs, dropdowns and the phone nav sheet have one).
- Do not hard-code hex colors in page files; add a token instead.
- Do not make ambient motion fast or large, and always respect `prefers-reduced-motion`.
- Do not hide information behind hover, or shrink text below 14px / targets below 44px to fit a table: switch to the
  card layout instead.
- Do not change Firestore values, routes or logic while restyling.

## 10. Suggested steps (one commit each, test before the next)

1. Tokens and font: new `@theme` palette and Figtree in `index.css`; temporarily alias the old names (`ink-*`,
   `paper-*`, `amber-*`, `sage-*`, `rust-*`) to the new values so nothing breaks; app background gradient.
2. `ui.js` restyle: buttons, inputs, labels, card, filter pills, badges; add tiles, hero, text styles, table classes.
3. Shell: `DashboardLayout` sidebar / phone bar, banners, page title + live dot component.
4. Motion kit: keyframes, reduced motion, `useCountUp`, row flash, toast, small burst, skeletons.
5. Login, Forgot password, Terms, Not found, Forced password change, suspended screen.
6. Clinic profile + documents viewer, Clinic sign-up request.
7. Open dates tile grid, Appointments (stats, filters, table / cards).
8. Get featured, Payments, Send feedback, My account.
9. Admin: Clinic applications, Featured clinics.
10. Admin: Eye condition info, Fees and reports with charts.
11. Remove the old token aliases and any leftover hex; accessibility pass (contrast, focus, keyboard, zoom, reduced
    motion, screen reader labels).
