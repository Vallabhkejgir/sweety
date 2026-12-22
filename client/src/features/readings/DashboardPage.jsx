import { AlertCircle, Bell, Calendar, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import {
  ChartSkeleton,
  SlotCardsSkeleton,
  StatCardsSkeleton,
} from '../../components/Skeleton.jsx';
import { StatCard } from '../../components/StatCard.jsx';
import { useToast } from '../../components/ToastProvider.jsx';
import {
  MAX_READINGS_PER_DAY,
  TIME_SLOTS,
  TIME_SLOT_LABELS,
} from '../../constants/readings.js';
import {
  enumerateTrailingDays,
  formatDisplayDate,
  getLocalToday,
} from '../../utils/date.js';
import { useCurrentUser } from '../auth/useAuth.js';
import { MonthlyTrendChart } from '../reports/MonthlyTrendChart.jsx';
import {
  useDailyReport,
  useMonthToDateReport,
  useMonthlyReport,
} from '../reports/useReports.js';
import { DeleteConfirmModal } from './DeleteConfirmModal.jsx';
import { ReadingFormModal } from './ReadingFormModal.jsx';
import {
  useCreateReading,
  useDeleteReading,
  useMyReminders,
  useUpdateReading,
} from './useReadings.js';

const EMPTY_SLOTS = Object.fromEntries(TIME_SLOTS.map((s) => [s, null]));

export function DashboardPage() {
  const today = getLocalToday();
  const toast = useToast();
  const { data: user } = useCurrentUser();
  const [selectedDate, setSelectedDate] = useState(today);

  const dailyQuery = useDailyReport(selectedDate);
  const { data: remindersData } = useMyReminders();
  const latestReminder = remindersData?.reminders?.[0] || null;

  const trailingSevenDates = useMemo(
    () => enumerateTrailingDays(selectedDate, 7),
    [selectedDate]
  );
  const spansPreviousMonth =
    trailingSevenDates[0].slice(0, 7) !== selectedDate.slice(0, 7);

  const mtdTrendQuery = useMonthToDateReport(selectedDate);
  const prevMonthTrendQuery = useMonthlyReport(selectedDate, spansPreviousMonth);

  const sevenDaySeries = useMemo(() => {
    const byDate = new Map();
    for (const day of prevMonthTrendQuery.data?.dailySeries || []) {
      byDate.set(day.date, day);
    }
    for (const day of mtdTrendQuery.data?.dailySeries || []) {
      byDate.set(day.date, day);
    }
    return trailingSevenDates.map(
      (date) =>
        byDate.get(date) || {
          date,
          average: null,
          highest: null,
          lowest: null,
          count: 0,
          slots: { ...EMPTY_SLOTS },
        }
    );
  }, [trailingSevenDates, prevMonthTrendQuery.data, mtdTrendQuery.data]);

  const createMutation = useCreateReading();
  const updateMutation = useUpdateReading();
  const deleteMutation = useDeleteReading();

  const [modalState, setModalState] = useState(null);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState(null);
  const [deletingReading, setDeletingReading] = useState(null);

  const dailyReport = dailyQuery.data;
  const readings = dailyReport?.readings || [];
  const stats = dailyReport?.stats || {
    count: 0,
    highest: null,
    lowest: null,
    average: null,
  };
  const readingBySlot = new Map(readings.map((r) => [r.timeSlot, r]));
  const occupiedSlots = readings.map((r) => r.timeSlot);
  const isDayFull = readings.length >= MAX_READINGS_PER_DAY;

  function openCreateModal(preferredSlot = null) {
    if (isDayFull) return;
    const firstOpenSlot =
      preferredSlot || TIME_SLOTS.find((s) => !readingBySlot.has(s)) || TIME_SLOTS[0];
    setServerError('');
    setServerFieldErrors(null);
    setModalState({
      mode: 'create',
      initialValues: {
        readingDate: selectedDate,
        timeSlot: firstOpenSlot,
        glucoseValue: '',
      },
    });
  }

  function openEditModal(reading) {
    setServerError('');
    setServerFieldErrors(null);
    setModalState({
      mode: 'edit',
      reading,
      initialValues: {
        readingDate: reading.readingDate,
        timeSlot: reading.timeSlot,
        glucoseValue: reading.glucoseValue,
      },
    });
  }

  async function handleFormSubmit(payload) {
    setServerError('');
    setServerFieldErrors(null);
    try {
      if (modalState.mode === 'edit') {
        await updateMutation.mutateAsync({
          id: modalState.reading.id,
          payload,
        });
        toast.success('Glucose reading updated.');
      } else {
        await createMutation.mutateAsync(payload);
        toast.success('Glucose reading saved.');
      }
      setModalState(null);
    } catch (err) {
      const msg = err.message || 'Unable to save reading.';
      setServerError(msg);
      setServerFieldErrors(err.fieldErrors || null);
      toast.error(msg);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingReading) return;
    try {
      await deleteMutation.mutateAsync(deletingReading.id);
      toast.success('Glucose reading deleted.');
      setDeletingReading(null);
    } catch (err) {
      toast.error(err.message || 'Unable to delete reading.');
    }
  }

  const progressPercent = Math.min(
    100,
    Math.round((stats.count / MAX_READINGS_PER_DAY) * 100)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Hello, {user?.name?.split(' ')[0] || 'there'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Daily glucose overview for {formatDisplayDate(selectedDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center">
            <Calendar className="h-4 w-4 text-slate-500 pointer-events-none absolute left-3" />
            <input
              type="date"
              aria-label="Select dashboard date"
              max={today}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || today)}
              className="rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>

          <Button
            onClick={() => openCreateModal()}
            disabled={isDayFull}
            title={
              isDayFull
                ? 'All 4 daily meal slots are recorded for this date'
                : 'Record a new glucose reading'
            }
          >
            <Plus className="h-4 w-4" />
            Add reading
          </Button>
        </div>
      </div>

      {/* Today's Progress indicator */}
      <div className="sweety-card p-4">
        <div className="flex items-center justify-between text-sm mb-2">
          <span className="font-medium text-slate-800">Today&apos;s Progress</span>
          <span className="font-semibold text-teal-800 tabular-nums">
            {stats.count} / {MAX_READINGS_PER_DAY} completed
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Today's Progress"
          aria-valuenow={stats.count}
          aria-valuemin={0}
          aria-valuemax={MAX_READINGS_PER_DAY}
          className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-teal-700 transition-[width] duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        {isDayFull && (
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              All 4 daily meal slots are occupied. Additional creation is disabled, while editing or deleting remains available on each card below.
            </span>
          </div>
        )}
        {!isDayFull && latestReminder && latestReminder.reminderDate === selectedDate && (
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-teal-50 border border-teal-200 px-3 py-2 text-xs text-teal-900">
            <Bell className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{latestReminder.message}</span>
          </div>
        )}
      </div>

      {dailyQuery.error && (
        <ErrorState
          message={dailyQuery.error.message || 'Failed to load readings.'}
          onRetry={() => dailyQuery.refetch()}
        />
      )}

      {/* Daily statistics */}
      {dailyQuery.isLoading ? (
        <StatCardsSkeleton />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <StatCard label="Highest" value={stats.highest} accent="high" />
          <StatCard label="Lowest" value={stats.lowest} accent="low" />
          <StatCard label="Average" value={stats.average} accent="avg" decimals={1} />
          <StatCard label="Total Readings" value={stats.count} unit="logged" />
        </div>
      )}

      {/* Four interactive meal-slot cards */}
      <section aria-labelledby="daily-slots-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="daily-slots-heading" className="text-base font-semibold text-slate-900">
            Meal slots ({formatDisplayDate(selectedDate)})
          </h2>
          <Link
            to="/reports"
            className="text-xs font-medium text-teal-800 hover:text-teal-900"
          >
            View reports →
          </Link>
        </div>

        {dailyQuery.isLoading ? (
          <SlotCardsSkeleton />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {TIME_SLOTS.map((slot) => {
              const reading = readingBySlot.get(slot);
              const slotLabel = TIME_SLOT_LABELS[slot];

              return (
                <div
                  key={slot}
                  data-testid={`slot-card-${slot}`}
                  className={`sweety-card p-4 flex items-center justify-between gap-3 transition-colors ${
                    reading
                      ? 'hover:border-teal-300'
                      : 'border-dashed hover:border-teal-500 hover:bg-teal-50/30'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      reading ? openEditModal(reading) : openCreateModal(slot)
                    }
                    aria-label={
                      reading
                        ? `Edit ${slotLabel} reading (${reading.glucoseValue} mg/dl)`
                        : `Add Reading for ${slotLabel}`
                    }
                    className="flex-1 text-left cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    <p className="text-sm font-medium text-slate-700">{slotLabel}</p>
                    {reading ? (
                      <div className="mt-1.5 flex items-baseline gap-1.5">
                        <span className="text-2xl font-semibold text-slate-900 tabular-nums">
                          {reading.glucoseValue}
                        </span>
                        <span className="text-xs text-slate-600">mg/dl</span>
                      </div>
                    ) : (
                      <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-teal-800">
                        <Plus className="h-3.5 w-3.5" />
                        Add Reading
                      </span>
                    )}
                  </button>

                  {reading && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(reading)}
                        aria-label={`Edit ${slotLabel}`}
                        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingReading(reading)}
                        aria-label={`Delete ${slotLabel}`}
                        className="rounded-lg p-2 text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Compact 7-day glucose trend chart */}
      <section aria-labelledby="seven-day-trend-heading">
        <h2 id="seven-day-trend-heading" className="sr-only">
          Seven-day glucose trend
        </h2>
        {mtdTrendQuery.isLoading || (spansPreviousMonth && prevMonthTrendQuery.isLoading) ? (
          <ChartSkeleton compact />
        ) : mtdTrendQuery.error ? (
          <ErrorState
            message={mtdTrendQuery.error.message || 'Unable to load 7-day trend.'}
            onRetry={() => {
              mtdTrendQuery.refetch();
              if (spansPreviousMonth) prevMonthTrendQuery.refetch();
            }}
          />
        ) : (
          <MonthlyTrendChart
            dailySeries={sevenDaySeries}
            title={`7-day glucose trend (${formatDisplayDate(trailingSevenDates[0])} – ${formatDisplayDate(selectedDate)})`}
            subtitle="Trailing 7 days ending on the selected date; missing days remain blank."
            compact
          />
        )}
      </section>

      <ReadingFormModal
        modalState={modalState}
        today={today}
        fallbackDate={selectedDate}
        fallbackOccupiedSlots={occupiedSlots}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        serverError={serverError}
        serverFieldErrors={serverFieldErrors}
        onSubmit={handleFormSubmit}
        onClose={() => setModalState(null)}
      />

      <DeleteConfirmModal
        reading={deletingReading}
        isDeleting={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingReading(null)}
      />
    </div>
  );
}
