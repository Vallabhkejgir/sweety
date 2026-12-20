export function StatCard({ label, value, unit = 'mg/dl', accent = 'default' }) {
  const accentStyles = {
    default: 'text-slate-900',
    high: 'text-amber-700',
    low: 'text-sky-700',
    avg: 'text-teal-700',
  };

  return (
    <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-2xs">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className={`text-2xl font-semibold tabular-nums ${accentStyles[accent] || accentStyles.default}`}>
          {value === null || value === undefined ? '—' : value}
        </span>
        {value !== null && value !== undefined && unit && (
          <span className="text-xs text-slate-500">{unit}</span>
        )}
      </div>
    </div>
  );
}
