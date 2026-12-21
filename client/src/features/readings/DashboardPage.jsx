import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Bell, Calendar, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { remindersApi } from '../../api/reminders.js';
import { Modal } from '../../components/Modal.jsx';
import { StatCard } from '../../components/StatCard.jsx';
import {
  MAX_READINGS_PER_DAY,
  TIME_SLOTS,
  TIME_SLOT_LABELS,
} from '../../constants/readings.js';
import { formatDisplayDate, getLocalToday } from '../../utils/date.js';
import { useCurrentUser } from '../auth/useAuth.js';
import { useDailyReport } from '../reports/useReports.js';
import { DeleteConfirmModal } from './DeleteConfirmModal.jsx';
import { ReadingForm } from './ReadingForm.jsx';
import {
  useCreateReading,
  useDeleteReading,
  useUpdateReading,
} from './useReadings.js';

export function DashboardPage() {
  const today = getLocalToday();
  const { data: user } = useCurrentUser();
  const [selectedDate, setSelectedDate] = useState(today);
  const { data: dailyReport, isLoading, error } = useDailyReport(selectedDate);
  const { data: remindersData } = useQuery({
    queryKey: ['reminders', 'mine'],
    queryFn: () => remindersApi.getMyReminders(),
  });
  const latestReminder = remindersData?.reminders?.[0] || null;

  const createMutation = useCreateReading();
  const updateMutation = useUpdateReading();
  const deleteMutation = useDeleteReading();

  const [modalState, setModalState] = useState(null); // { mode: 'create'|'edit', reading?, initialValues }
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState(null);
  const [deletingReading, setDeletingReading] = useState(null);

  const readings = dailyReport?.readings || [];
  const stats = dailyReport?.stats || { count: 0, highest: null, lowest: null, average: null };
  const readingBySlot = new Map(readings.map((r) => [r.timeSlot, r]));
  const occupiedSlots = readings.map((r) => r.timeSlot);
  const isDayFull = readings.length >= MAX_READINGS_PER_DAY;

  function openCreateModal(preferredSlot) {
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
      } else {
        await createMutation.mutateAsync(payload);
      }
      setModalState(null);
    } catch (err) {
      setServerError(err.message || 'Unable to save reading.');
      setServerFieldErrors(err.fieldErrors || null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingReading) return;
    await deleteMutation.mutateAsync(deletingReading.id);
    setDeletingReading(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Hello, {user?.name?.split(' ')[0] || 'there'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Daily glucose overview for {formatDisplayDate(selectedDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center">
            <Calendar className="h-4 w-4 text-slate-400 pointer-events-none absolute left-3" />
            <input
              type="date"
              aria-label="Select dashboard date"
              max={today}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || today)}
              className="rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add reading
          </button>
        </div>
      </div>

      {/* Daily progress bar */}
      <div className="rounded-xl bg-white border border-slate-200 p-4">
        <div className="flex items-center justify-between text-sm mb-2">
          <span className="font-medium text-slate-700">Daily log progress</span>
          <span className="font-semibold text-teal-700 tabular-nums">
            {stats.count} / {MAX_READINGS_PER_DAY} readings
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-teal-600 transition-all duration-300"
            style={{ width: `${Math.min(100, (stats.count / MAX_READINGS_PER_DAY) * 100)}%` }}
          />
        </div>
        {isDayFull && (
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              You can add only 4 readings per day. You can still edit or delete any reading below.
            </span>
          </div>
        )}
        {!isDayFull && latestReminder && latestReminder.reminderDate === selectedDate && (
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-teal-50 border border-teal-200 px-3 py-2 text-xs text-teal-800">
            <Bell className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{latestReminder.message}</span>
          </div>
        )}
      </div>

      {/* Daily statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard label="Highest" value={stats.highest} accent="high" />
        <StatCard label="Lowest" value={stats.lowest} accent="low" />
        <StatCard label="Average" value={stats.average} accent="avg" />
        <StatCard label="Readings" value={stats.count} unit="logged" />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error.message || 'Failed to load readings.'}
        </div>
      )}

      {/* Four fixed meal-slot cards */}
      <section aria-labelledby="daily-slots-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="daily-slots-heading" className="text-base font-semibold text-slate-900">
            Daily readings by meal slot
          </h2>
          <Link
            to="/reports"
            className="text-xs font-medium text-teal-700 hover:text-teal-800"
          >
            View monthly reports →
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {TIME_SLOTS.map((slot) => (
              <div
                key={slot}
                className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {TIME_SLOTS.map((slot) => {
              const reading = readingBySlot.get(slot);
              return (
                <div
                  key={slot}
                  className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-slate-700">
                        {TIME_SLOT_LABELS[slot]}
                      </p>
                      {reading ? (
                        <div className="mt-1.5 flex items-baseline gap-1.5">
                          <span className="text-2xl font-semibold text-slate-900 tabular-nums">
                            {reading.glucoseValue}
                          </span>
                          <span className="text-xs text-slate-500">mg/dl</span>
                        </div>
                      ) : (
                        <p className="mt-2 text-sm text-slate-400">Not recorded</p>
                      )}
                    </div>

                    {reading ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(reading)}
                          aria-label={`Edit ${TIME_SLOT_LABELS[slot]} reading`}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingReading(reading)}
                          aria-label={`Delete ${TIME_SLOT_LABELS[slot]} reading`}
                          className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 transition cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCreateModal(slot)}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-100 transition cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Modal
        isOpen={Boolean(modalState)}
        onClose={() => setModalState(null)}
        title={modalState?.mode === 'edit' ? 'Edit reading' : 'Add glucose reading'}
      >
        {modalState && (
          <ReadingForm
            mode={modalState.mode}
            initialValues={modalState.initialValues}
            occupiedSlots={occupiedSlots}
            today={today}
            isSubmitting={createMutation.isPending || updateMutation.isPending}
            serverError={serverError}
            serverFieldErrors={serverFieldErrors}
            onSubmit={handleFormSubmit}
            onCancel={() => setModalState(null)}
          />
        )}
      </Modal>

      <DeleteConfirmModal
        reading={deletingReading}
        isDeleting={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingReading(null)}
      />
    </div>
  );
}
