export function SkeletonBlock({ className = 'h-6 w-full' }) {
  return (
    <div
      aria-hidden="true"
      data-testid="skeleton-loader"
      className={`rounded-lg bg-slate-200/75 animate-pulse ${className}`.trim()}
    />
  );
}

export function StatCardsSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="sweety-card p-4 space-y-3">
          <SkeletonBlock className="h-3 w-20" />
          <SkeletonBlock className="h-7 w-24" />
        </div>
      ))}
    </div>
  );
}

export function SlotCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5" aria-busy="true">
      {[1, 2, 3, 4].map((idx) => (
        <div key={idx} className="sweety-card p-4 space-y-3">
          <SkeletonBlock className="h-4 w-32" />
          <SkeletonBlock className="h-7 w-20" />
        </div>
      ))}
    </div>
  );
}

export function HistorySkeleton() {
  return (
    <div className="sweety-card p-4 space-y-3" aria-busy="true">
      {[1, 2, 3, 4, 5].map((idx) => (
        <SkeletonBlock key={idx} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function ChartSkeleton({ compact = false }) {
  return (
    <div className="sweety-card p-4 sm:p-5 space-y-4" aria-busy="true">
      <SkeletonBlock className="h-4 w-44" />
      <SkeletonBlock className={compact ? 'h-48 w-full' : 'h-72 w-full'} />
    </div>
  );
}
