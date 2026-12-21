import { apiFetch } from './client.js';

export const doctorApi = {
  getPatients() {
    return apiFetch('/api/doctor/patients');
  },
  getPatientDailyReport(patientId, date) {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiFetch(`/api/doctor/patients/${patientId}/reports/daily${query}`);
  },
  getPatientMonthToDateReport(patientId, date) {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiFetch(`/api/doctor/patients/${patientId}/reports/month-to-date${query}`);
  },
  getPatientMonthlyReport(patientId, date) {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiFetch(`/api/doctor/patients/${patientId}/reports/monthly${query}`);
  },
  getReminders() {
    return apiFetch('/api/doctor/reminders');
  },
  runReminders(date) {
    return apiFetch('/api/doctor/reminders/run', {
      method: 'POST',
      body: date ? { date } : {},
    });
  },
};
