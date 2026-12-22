export function Input({
  id,
  label,
  as = 'input',
  error = '',
  suffix = null,
  className = '',
  children,
  ...rest
}) {
  const errorId = error && id ? `${id}-error` : undefined;
  const borderClass = error
    ? 'border-red-400 focus:border-red-600 focus:ring-red-600/20'
    : 'border-slate-300 focus:border-teal-700 focus:ring-teal-700/20';

  const baseFieldClass = `w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${borderClass} ${suffix ? 'pr-16' : ''} ${className}`.trim();

  return (
    <div>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1">
          {label}
        </label>
      )}
      <div className="relative">
        {as === 'select' ? (
          <select
            id={id}
            aria-invalid={Boolean(error)}
            aria-describedby={errorId}
            className={baseFieldClass}
            {...rest}
          >
            {children}
          </select>
        ) : (
          <input
            id={id}
            aria-invalid={Boolean(error)}
            aria-describedby={errorId}
            className={baseFieldClass}
            {...rest}
          />
        )}
        {suffix && (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">
            {suffix}
          </span>
        )}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
