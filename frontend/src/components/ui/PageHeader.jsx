export default function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-6 no-print">
      <div className="min-w-0 lg:shrink-0">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight whitespace-nowrap">{title}</h2>
        {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md leading-relaxed">{subtitle}</p>}
      </div>
      {actions && <div className="flex w-full lg:w-auto flex-wrap items-center justify-start lg:justify-end gap-2">{actions}</div>}
    </div>
  );
}
