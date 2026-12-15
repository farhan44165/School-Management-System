export function SkeletonBox({ className = 'h-4 w-full' }) {
  return <div className={`skeleton-shimmer rounded-lg ${className}`} />;
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <SkeletonBox className="h-5 w-40 rounded-full" />
        <SkeletonBox className="h-7 w-64" />
        <SkeletonBox className="h-4 w-80" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <SkeletonBox className="h-3.5 w-24" />
              <SkeletonBox className="h-8 w-8 rounded-lg" />
            </div>
            <SkeletonBox className="h-7 w-20" />
            <SkeletonBox className="h-3 w-32" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <SkeletonBox className="h-3.5 w-32" />
            <SkeletonBox className="h-6 w-28" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <SkeletonBox className="h-4 w-40" />
            <SkeletonBox className="h-28 w-full rounded-xl" />
            <SkeletonBox className="h-3.5 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 6 }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="p-4 border-b bg-slate-50 flex flex-wrap gap-3">
        <SkeletonBox className="h-9 w-56" />
        <SkeletonBox className="h-9 w-36" />
        <SkeletonBox className="h-9 w-36" />
      </div>
      <div className="divide-y divide-slate-100 p-4 space-y-3">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="grid gap-3 pt-2 first:pt-0" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }).map((__, c) => (
              <SkeletonBox key={c} className="h-4 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardsSkeleton({ count = 8 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex justify-between items-center">
            <SkeletonBox className="h-4 w-24" />
            <SkeletonBox className="h-5 w-16 rounded-full" />
          </div>
          <div className="flex gap-2">
            <SkeletonBox className="h-5 w-14" />
            <SkeletonBox className="h-5 w-14" />
          </div>
          <SkeletonBox className="h-3.5 w-32" />
        </div>
      ))}
    </div>
  );
}
