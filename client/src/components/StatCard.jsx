export function StatCard({
  label,
  value,
  unit = 'mg/dl',
  accent = 'default',
  decimals = null,
}) {
  const accentStyles = {
    default: 'text-slate-900',
    high: 'text-amber-800',
    low: 'text-sky-800',
    avg: 'text-teal-800',
  };

  const hasValue = value !== null && value !== undefined && value !== '';
  const displayValue =
    hasValue && typeof decimals === 'number' && Number.isFinite(Number(value))
      ? Number(value).toFixed(decimals)
      : hasValue
        ? value
        : '—';

  return (
    <div className="sweety-card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-600">
        {label}
      </p>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span
          className={`text-2xl font-semibold tabular-nums ${accentStyles[accent] || accentStyles.default}`}
        >
          {displayValue}
        </span>
        {hasValue && unit && (
          <span className="text-xs text-slate-600">{unit}</span>
        )}
      </div>
    </div>
  );
}
