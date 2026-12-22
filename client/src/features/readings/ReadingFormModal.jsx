import { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal.jsx';
import { isValidCalendarDate } from '../../utils/date.js';
import { useDailyReport } from '../reports/useReports.js';
import { ReadingForm } from './ReadingForm.jsx';

export function ReadingFormModal({
  modalState,
  today,
  fallbackDate = null,
  fallbackOccupiedSlots = [],
  isSubmitting = false,
  serverError = '',
  serverFieldErrors = null,
  onSubmit,
  onClose,
}) {
  const isOpen = Boolean(modalState);
  const initialDate = modalState?.initialValues?.readingDate || today;
  const [activeDate, setActiveDate] = useState(initialDate);

  useEffect(() => {
    if (modalState?.initialValues?.readingDate) {
      setActiveDate(modalState.initialValues.readingDate);
    }
  }, [modalState]);

  const shouldQueryDate = isOpen && isValidCalendarDate(activeDate);
  const { data: dayReport } = useDailyReport(activeDate, shouldQueryDate);

  const occupiedSlots = dayReport?.readings
    ? dayReport.readings.map((r) => r.timeSlot)
    : activeDate === fallbackDate
      ? fallbackOccupiedSlots
      : [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalState?.mode === 'edit' ? 'Edit reading' : 'Add glucose reading'}
    >
      {modalState && (
        <ReadingForm
          mode={modalState.mode}
          initialValues={modalState.initialValues}
          occupiedSlots={occupiedSlots}
          today={today}
          isSubmitting={isSubmitting}
          serverError={serverError}
          serverFieldErrors={serverFieldErrors}
          onDateChange={setActiveDate}
          onSubmit={onSubmit}
          onCancel={onClose}
        />
      )}
    </Modal>
  );
}
