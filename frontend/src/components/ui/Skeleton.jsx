export function SkeletonBox({ className = 'h-4 w-full', delay = 0, style }) {
  return (
    <div
      className={`skeleton-shimmer rounded-lg ${className}`}
      style={{ animationDelay: delay ? `${delay}ms` : undefined, ...style }}
    />
  );
}

const ROW_WIDTHS = ['w-20', 'w-32', 'w-24', 'w-28', 'w-20', 'w-16', 'w-24', 'w-16'];
const BAR_HEIGHTS = ['h-12', 'h-20', 'h-16', 'h-24', 'h-14', 'h-28', 'h-18', 'h-22'];
const CARD_ACCENTS = [
  'bg-primary-500/25',
  'bg-indigo-500/25',
  'bg-violet-500/25',
  'bg-emerald-500/25',
  'bg-amber-500/25',
  'bg-rose-500/25',
  'bg-pink-500/25',
  'bg-cyan-500/25',
];

export function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
      {/* Hero Banner */}
      <div className="relative bg-white border border-slate-200/90 rounded-2xl p-6 overflow-hidden shadow-sm">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary-500/35 via-teal-400/25 to-indigo-400/25" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2.5 flex-1 min-w-[220px]">
            <SkeletonBox className="h-5 w-36 rounded-full" delay={0} />
            <SkeletonBox className="h-7 w-64 max-w-full" delay={60} />
            <SkeletonBox className="h-3.5 w-80 max-w-full" delay={120} />
          </div>
          <div className="flex items-center gap-2.5">
            <SkeletonBox className="h-9 w-28 rounded-xl" delay={140} />
            <SkeletonBox className="h-9 w-32 rounded-xl" delay={200} />
          </div>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex justify-between items-center">
              <SkeletonBox className="h-3 w-24" delay={i * 70} />
              <SkeletonBox className="h-9 w-9 rounded-xl" delay={i * 70 + 40} />
            </div>
            <SkeletonBox className="h-7 w-24" delay={i * 70 + 80} />
            <div className="flex items-center gap-2">
              <SkeletonBox className="h-4 w-12 rounded-full" delay={i * 70 + 110} />
              <SkeletonBox className="h-3 w-24" delay={i * 70 + 130} />
            </div>
          </div>
        ))}
      </div>

      {/* 3 Secondary Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
            <SkeletonBox className="h-10 w-10 rounded-xl shrink-0" delay={i * 80} />
            <div className="space-y-2 flex-1">
              <SkeletonBox className="h-3 w-28" delay={i * 80 + 40} />
              <SkeletonBox className="h-5 w-20" delay={i * 80 + 80} />
            </div>
          </div>
        ))}
      </div>

      {/* 3 Chart / Feed Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Mini Bar Chart Card */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <SkeletonBox className="h-4 w-36" delay={0} />
            <SkeletonBox className="h-5 w-16 rounded-full" delay={60} />
          </div>
          <div className="flex items-end justify-between gap-2 h-28 pt-2">
            {BAR_HEIGHTS.map((h, i) => (
              <SkeletonBox key={i} className={`flex-1 rounded-t-lg rounded-b-sm ${h}`} delay={i * 55} />
            ))}
          </div>
          <SkeletonBox className="h-3 w-2/3" delay={200} />
        </div>

        {/* Activity Feed Card */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-3.5">
          <SkeletonBox className="h-4 w-36" delay={60} />
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <SkeletonBox className="h-8 w-8 rounded-full shrink-0" delay={i * 80 + 60} />
              <div className="space-y-1.5 flex-1">
                <SkeletonBox className="h-3.5 w-4/5" delay={i * 80 + 90} />
                <SkeletonBox className="h-2.5 w-1/2" delay={i * 80 + 120} />
              </div>
            </div>
          ))}
        </div>

        {/* Summary Card */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <SkeletonBox className="h-4 w-32" delay={100} />
            <SkeletonBox className="h-6 w-6 rounded-lg" delay={140} />
          </div>
          <div className="space-y-2.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <SkeletonBox className="h-3 w-24" delay={i * 70 + 100} />
                <SkeletonBox className="h-3 w-16" delay={i * 70 + 140} />
              </div>
            ))}
          </div>
          <SkeletonBox className="h-8 w-full rounded-xl" delay={260} />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 6 }) {
  const safeCols = Math.max(2, cols);
  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden" aria-busy="true" aria-label="Loading table">
      {/* Toolbar */}
      <div className="p-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[200px]">
          <SkeletonBox className="h-9 w-56 max-w-full rounded-xl" delay={0} />
          <SkeletonBox className="h-9 w-32 rounded-xl" delay={55} />
          <SkeletonBox className="h-9 w-32 rounded-xl hidden sm:block" delay={110} />
        </div>
        <SkeletonBox className="h-9 w-28 rounded-xl" delay={140} />
      </div>

      {/* Header Strip */}
      <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/40 grid gap-3 items-center" style={{ gridTemplateColumns: `repeat(${safeCols}, minmax(0, 1fr))` }}>
        {Array.from({ length: safeCols }).map((_, c) => (
          <SkeletonBox key={c} className={`h-2.5 ${c === safeCols - 1 ? 'w-12 ml-auto' : 'w-16'} rounded-full`} delay={c * 35} />
        ))}
      </div>

      {/* Staggered Rows */}
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, r) => {
          const baseDelay = r * 65;
          return (
            <div
              key={r}
              className="px-4 py-3 grid gap-3 items-center"
              style={{ gridTemplateColumns: `repeat(${safeCols}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: safeCols }).map((__, c) => {
                if (c === 0) {
                  return <SkeletonBox key={c} className="h-3.5 w-20 font-mono rounded-md" delay={baseDelay} />;
                }
                if (c === 1) {
                  return (
                    <div key={c} className="flex items-center gap-2 min-w-0">
                      <SkeletonBox className="h-7 w-7 rounded-full shrink-0" delay={baseDelay + 35} />
                      <SkeletonBox className="h-3.5 w-full max-w-[120px]" delay={baseDelay + 60} />
                    </div>
                  );
                }
                if (c === safeCols - 1) {
                  return (
                    <div key={c} className="flex items-center justify-end gap-1.5">
                      <SkeletonBox className="h-6 w-6 rounded-md" delay={baseDelay + 90} />
                      <SkeletonBox className="h-6 w-6 rounded-md" delay={baseDelay + 120} />
                    </div>
                  );
                }
                if (c === safeCols - 2) {
                  return <SkeletonBox key={c} className="h-5 w-16 rounded-full" delay={baseDelay + c * 25} />;
                }
                return <SkeletonBox key={c} className={`h-3.5 max-w-full ${ROW_WIDTHS[(r + c) % ROW_WIDTHS.length]}`} delay={baseDelay + c * 25} />;
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CardsSkeleton({ count = 8 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5" aria-busy="true" aria-label="Loading cards">
      {Array.from({ length: count }).map((_, i) => {
        const d = i * 65;
        return (
          <div key={i} className="relative bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden">
            <div className={`h-1.5 w-full ${CARD_ACCENTS[i % CARD_ACCENTS.length]}`} />
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <SkeletonBox className="h-10 w-10 rounded-xl" delay={d} />
                <SkeletonBox className="h-6 w-20 rounded-full" delay={d + 40} />
              </div>
              <SkeletonBox className="h-5 w-28" delay={d + 70} />
              <div className="flex gap-1.5">
                <SkeletonBox className="h-6 w-16 rounded-lg" delay={d + 95} />
                <SkeletonBox className="h-6 w-16 rounded-lg" delay={d + 120} />
              </div>
              <SkeletonBox className="h-8 w-full rounded-lg" delay={d + 145} />
              <div className="flex items-center gap-2 pt-1">
                <SkeletonBox className="h-9 flex-1 rounded-xl" delay={d + 170} />
                <SkeletonBox className="h-9 w-9 rounded-xl shrink-0" delay={d + 195} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
