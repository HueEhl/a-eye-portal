// Loading placeholders in the shape of the content, instead of "Loading…".
// Screen readers still hear "Loading".

export function Skeleton({ className = '' }) {
  return <span aria-hidden="true" className={`aeye-skeleton block rounded-full ${className}`} />;
}

// A few list rows: a title bar and a shorter line under it
export function SkeletonRows({ count = 3 }) {
  return (
    <div className="space-y-3">
      <span className="sr-only">Loading</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-3xl border border-hairline bg-glass p-4">
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="mt-3 h-3 w-3/5" />
        </div>
      ))}
    </div>
  );
}

// A row of stat tiles
export function SkeletonTiles({ count = 2 }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <span className="sr-only">Loading</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="min-h-28 rounded-3xl border border-hairline bg-glass p-5">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="mt-4 h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}
