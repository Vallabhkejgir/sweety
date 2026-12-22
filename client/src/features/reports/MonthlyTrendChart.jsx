import { useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  TIME_SLOTS,
  TIME_SLOT_COLORS,
  TIME_SLOT_LABELS,
} from '../../constants/readings.js';
import {
  formatDisplayDate,
  formatOneDecimal,
  formatShortDate,
} from '../../utils/date.js';

export function CustomTrendTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-md text-xs space-y-1.5">
      <p className="font-semibold text-slate-900">{formatDisplayDate(point.date)}</p>
      {point.count === 0 ? (
        <p className="text-slate-600">No readings recorded</p>
      ) : (
        <>
          <p className="text-teal-800 font-medium tabular-nums">
            Daily average: {formatOneDecimal(point.average)} mg/dl (range {point.lowest}–
            {point.highest} mg/dl)
          </p>
          <div className="space-y-0.5 pt-1 border-t border-slate-100">
            {TIME_SLOTS.map((slot) => {
              const val = point.slots?.[slot];
              if (val === null || val === undefined) return null;
              return (
                <div key={slot} className="flex items-center justify-between gap-4">
                  <span className="text-slate-600">{TIME_SLOT_LABELS[slot]}</span>
                  <span className="font-medium text-slate-900 tabular-nums">
                    {val} mg/dl
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function MonthlyTrendChart({
  dailySeries = [],
  title = 'Glucose trend',
  subtitle = 'Days with no readings appear as gaps rather than zero values.',
  compact = false,
}) {
  const [viewMode, setViewMode] = useState('average'); // 'average' | 'slots'

  const chartData = dailySeries.map((day) => ({
    ...day,
    average: day.average ?? null,
    label: formatShortDate(day.date),
    MORNING_FASTING: day.slots?.MORNING_FASTING ?? null,
    AFTER_BREAKFAST: day.slots?.AFTER_BREAKFAST ?? null,
    AFTER_LUNCH: day.slots?.AFTER_LUNCH ?? null,
    AFTER_DINNER: day.slots?.AFTER_DINNER ?? null,
  }));

  return (
    <div className="sweety-card p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-600">{subtitle}</p>}
        </div>

        <div
          className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 self-start"
          role="group"
          aria-label="Chart series mode"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'average'}
            onClick={() => setViewMode('average')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition cursor-pointer ${
              viewMode === 'average'
                ? 'bg-white text-teal-800 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daily average
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'slots'}
            onClick={() => setViewMode('slots')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition cursor-pointer ${
              viewMode === 'slots'
                ? 'bg-white text-teal-800 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            By meal slot
          </button>
        </div>
      </div>

      <div className={compact ? 'h-52 w-full' : 'h-72 w-full'}>
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          minHeight={compact ? 180 : 240}
        >
          <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#475569' }}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              minTickGap={18}
            />
            <YAxis
              domain={['auto', 'auto']}
              tick={{ fontSize: 11, fill: '#475569' }}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              unit=" mg/dl"
              width={72}
            />
            <Tooltip content={<CustomTrendTooltip />} />
            {viewMode === 'average' ? (
              <Line
                type="monotone"
                dataKey="average"
                name="Daily average"
                stroke="#0f766e"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#0f766e' }}
                activeDot={{ r: 5 }}
                connectNulls={false}
              />
            ) : (
              <>
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {TIME_SLOTS.map((slot) => (
                  <Line
                    key={slot}
                    type="monotone"
                    dataKey={slot}
                    name={TIME_SLOT_LABELS[slot]}
                    stroke={TIME_SLOT_COLORS[slot]}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    connectNulls={false}
                  />
                ))}
              </>
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
