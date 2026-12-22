import { Button } from '../../components/Button.jsx';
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
            <Button variant="secondary" onClick={onCancel} disabled={isDeleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={onConfirm} disabled={isDeleting}>
              {isDeleting ? 'Deleting...' : 'Delete'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
