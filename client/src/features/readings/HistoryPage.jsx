import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { HistorySkeleton } from '../../components/Skeleton.jsx';
import { useToast } from '../../components/ToastProvider.jsx';
import { TIME_SLOTS, TIME_SLOT_LABELS } from '../../constants/readings.js';
import { formatDisplayDate, getLocalToday } from '../../utils/date.js';
import { DeleteConfirmModal } from './DeleteConfirmModal.jsx';
import { ReadingFormModal } from './ReadingFormModal.jsx';
import {
  useCreateReading,
  useDeleteReading,
  useReadingsList,
  useUpdateReading,
} from './useReadings.js';

export function HistoryPage() {
  const today = getLocalToday();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [slot, setSlot] = useState('');

  const listQuery = useReadingsList({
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

  const readings = listQuery.data?.data || [];
  const pagination = listQuery.data?.pagination || {
    page: 1,
    limit: 20,
    totalItems: 0,
    totalPages: 0,
  };

  // Automatically navigate back when deleting the last item on a page leaves it empty
  useEffect(() => {
    if (
      !listQuery.isLoading &&
      page > 1 &&
      readings.length === 0 &&
      pagination.totalPages > 0 &&
      page > pagination.totalPages
    ) {
      setPage(pagination.totalPages);
    } else if (
      !listQuery.isLoading &&
      page > 1 &&
      readings.length === 0 &&
      pagination.totalItems === 0
    ) {
      setPage(1);
    }
  }, [
    listQuery.isLoading,
    page,
    readings.length,
    pagination.totalPages,
    pagination.totalItems,
  ]);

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
        timeSlot: null,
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
    const wasLastOnPage = readings.length === 1 && page > 1;
    try {
      await deleteMutation.mutateAsync(deletingReading.id);
      toast.success('Glucose reading deleted.');
      setDeletingReading(null);
      if (wasLastOnPage) {
        setPage((prev) => Math.max(1, prev - 1));
      }
    } catch (err) {
      toast.error(err.message || 'Unable to delete reading.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Reading History</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Browse, filter, edit, or delete past glucose measurements.
          </p>
        </div>

        <Button onClick={openCreate} className="self-start sm:self-auto">
          <Plus className="h-4 w-4" />
          Add reading
        </Button>
      </div>

      {/* Filters */}
      <div className="sweety-card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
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
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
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
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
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
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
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
          <Button variant="secondary" onClick={resetFilters} className="w-full py-1.5">
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        </div>
      </div>

      {listQuery.error && (
        <ErrorState
          message={listQuery.error.message || 'Unable to load history.'}
          onRetry={() => listQuery.refetch()}
        />
      )}

      {listQuery.isLoading ? (
        <HistorySkeleton />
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
            <Button onClick={from || to || slot ? resetFilters : openCreate}>
              {from || to || slot ? 'Reset filters' : 'Add your first reading'}
            </Button>
          }
        />
      ) : (
        <div className="sweety-card overflow-hidden">
          {/* Mobile responsive cards (<768px) */}
          <div data-testid="history-mobile-cards" className="md:hidden divide-y divide-slate-200">
            {readings.map((reading) => (
              <div key={reading.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-600">
                    {formatDisplayDate(reading.readingDate)}
                  </p>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">
                    {TIME_SLOT_LABELS[reading.timeSlot]}
                  </p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                    {reading.glucoseValue}{' '}
                    <span className="text-xs font-normal text-slate-600">mg/dl</span>
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(reading)}
                    aria-label={`Edit reading on ${reading.readingDate}`}
                    className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingReading(reading)}
                    aria-label={`Delete reading on ${reading.readingDate}`}
                    className="rounded-lg p-2 text-slate-600 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table (>=768px) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-600">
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
                      <span className="text-xs font-normal text-slate-600">mg/dl</span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(reading)}
                        aria-label={`Edit reading on ${reading.readingDate}`}
                        className="inline-flex rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingReading(reading)}
                        aria-label={`Delete reading on ${reading.readingDate}`}
                        className="inline-flex rounded-lg p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-700 ml-1 cursor-pointer"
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
              Page {pagination.page} of {Math.max(1, pagination.totalPages)} (
              {pagination.totalItems}{' '}
              {pagination.totalItems === 1 ? 'reading' : 'readings'})
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      <ReadingFormModal
        modalState={modalState}
        today={today}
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
