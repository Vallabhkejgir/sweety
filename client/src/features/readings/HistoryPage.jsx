import { ChevronLeft, ChevronRight, ClipboardList, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '../../components/EmptyState.jsx';
import { Modal } from '../../components/Modal.jsx';
import { TIME_SLOTS, TIME_SLOT_LABELS } from '../../constants/readings.js';
import { formatDisplayDate, getLocalToday } from '../../utils/date.js';
import { DeleteConfirmModal } from './DeleteConfirmModal.jsx';
import { ReadingForm } from './ReadingForm.jsx';
import {
  useCreateReading,
  useDeleteReading,
  useReadingsList,
  useUpdateReading,
} from './useReadings.js';

export function HistoryPage() {
  const today = getLocalToday();
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [slot, setSlot] = useState('');

  const { data, isLoading, error } = useReadingsList({
    page,
    limit: 20,
    from: from || undefined,
    to: to || undefined,
    slot: slot || undefined,
  });

  const createMutation = useCreateReading();
  const updateMutation = useUpdateReading();
  const deleteMutation = useDeleteReading();

  const [modalState, setModalState] = useState(null);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState(null);
  const [deletingReading, setDeletingReading] = useState(null);

  const readings = data?.data || [];
  const pagination = data?.pagination || { page: 1, limit: 20, totalItems: 0, totalPages: 0 };

  function resetFilters() {
    setFrom('');
    setTo('');
    setSlot('');
    setPage(1);
  }

  function openCreate() {
    setServerError('');
    setServerFieldErrors(null);
    setModalState({
      mode: 'create',
      initialValues: {
        readingDate: today,
        timeSlot: TIME_SLOTS[0],
        glucoseValue: '',
      },
    });
  }

  function openEdit(reading) {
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
        await updateMutation.mutateAsync({ id: modalState.reading.id, payload });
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
          <h1 className="text-2xl font-semibold text-slate-900">Reading History</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Browse, filter, edit, or delete past glucose measurements.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Add reading
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-xl bg-white border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label htmlFor="filter-from" className="block text-xs font-medium text-slate-600 mb-1">
            From date
          </label>
          <input
            id="filter-from"
            type="date"
            max={today}
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="filter-to" className="block text-xs font-medium text-slate-600 mb-1">
            To date
          </label>
          <input
            id="filter-to"
            type="date"
            max={today}
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="filter-slot" className="block text-xs font-medium text-slate-600 mb-1">
            Time slot
          </label>
          <select
            id="filter-slot"
            value={slot}
            onChange={(e) => {
              setSlot(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          >
            <option value="">All slots</option>
            {TIME_SLOTS.map((s) => (
              <option key={s} value={s}>
                {TIME_SLOT_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <button
            type="button"
            onClick={resetFilters}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error.message || 'Unable to load history.'}
        </div>
      )}

      {isLoading ? (
        <div className="h-48 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : readings.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No readings found"
          description={
            from || to || slot
              ? 'No readings match your current filters. Try adjusting or resetting the filters.'
              : 'You have not recorded any blood glucose readings yet.'
          }
          action={
            <button
              type="button"
              onClick={from || to || slot ? resetFilters : openCreate}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 cursor-pointer"
            >
              {from || to || slot ? 'Reset filters' : 'Add your first reading'}
            </button>
          }
        />
      ) : (
        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Time slot</th>
                  <th className="px-4 py-3 text-right">Glucose</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {readings.map((reading) => (
                  <tr key={reading.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {formatDisplayDate(reading.readingDate)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {TIME_SLOT_LABELS[reading.timeSlot]}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {reading.glucoseValue}{' '}
                      <span className="text-xs font-normal text-slate-500">mg/dl</span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(reading)}
                        aria-label={`Edit reading on ${reading.readingDate}`}
                        className="inline-flex rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingReading(reading)}
                        aria-label={`Delete reading on ${reading.readingDate}`}
                        className="inline-flex rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 ml-1 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {pagination.page} of {Math.max(1, pagination.totalPages)} ({pagination.totalItems}{' '}
              {pagination.totalItems === 1 ? 'reading' : 'readings'})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(modalState)}
        onClose={() => setModalState(null)}
        title={modalState?.mode === 'edit' ? 'Edit reading' : 'Add glucose reading'}
      >
        {modalState && (
          <ReadingForm
            mode={modalState.mode}
            initialValues={modalState.initialValues}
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
