import { Modal } from '../../components/Modal.jsx';
import { TIME_SLOT_LABELS } from '../../constants/readings.js';
import { formatDisplayDate } from '../../utils/date.js';

export function DeleteConfirmModal({ reading, isDeleting, onConfirm, onCancel }) {
  return (
    <Modal isOpen={Boolean(reading)} onClose={onCancel} title="Delete reading">
      {reading && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Are you sure you want to permanently delete your{' '}
            <span className="font-medium text-slate-900">
              {TIME_SLOT_LABELS[reading.timeSlot]}
            </span>{' '}
            reading of{' '}
            <span className="font-medium text-slate-900">
              {reading.glucoseValue} mg/dl
            </span>{' '}
            on{' '}
            <span className="font-medium text-slate-900">
              {formatDisplayDate(reading.readingDate)}
            </span>
            ?
          </p>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isDeleting}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
