import { text } from './ui';

// The title at the top of a page, with an optional "Live" dot for pages that update in real time.
// live: leave out for pages that don't update live; true while updates work; false if they stopped.
export default function PageTitle({ title, description, live, children }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className={text.pageTitle}>{title}</h2>
          {live !== undefined && <LiveDot ok={live} />}
        </div>
        {description && <p className={`mt-1 max-w-prose ${text.sub}`}>{description}</p>}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  );
}

export function LiveDot({ ok = true }) {
  return (
    <span className={`inline-flex items-center gap-2 ${text.caption}`}>
      <span aria-hidden="true" className={`relative inline-flex size-2 rounded-full ${ok ? 'bg-mint aeye-live' : 'bg-ink-3'}`} />
      <span aria-hidden="true">{ok ? 'Live' : 'Not updating'}</span>
      <span className="sr-only">{ok ? 'Updates live' : 'Not updating right now'}</span>
    </span>
  );
}
