import { apiFetch } from './client.js';

export const doctorApi = {
  getPatients(options = {}) {
    return apiFetch('/api/doctor/patients', options);
  },
  getPatientDailyReport(patientId, date, options = {}) {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiFetch(
      `/api/doctor/patients/${patientId}/reports/daily${query}`,
      options
    );
  },
  getPatientMonthToDateReport(patientId, date, options = {}) {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiFetch(
      `/api/doctor/patients/${patientId}/reports/month-to-date${query}`,
      options
    );
  },
  getPatientMonthlyReport(patientId, date, options = {}) {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiFetch(
      `/api/doctor/patients/${patientId}/reports/monthly${query}`,
      options
    );
  },
  getReminders(options = {}) {
    return apiFetch('/api/doctor/reminders', options);
  },
  runReminders(date) {
    return apiFetch('/api/doctor/reminders/run', {
      method: 'POST',
      body: date ? { date } : {},
    });
  },
};
