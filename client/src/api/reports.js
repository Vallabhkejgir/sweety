import { apiFetch } from './client.js';

export const reportsApi = {
  daily: (date) =>
    apiFetch(`/api/reports/daily?date=${encodeURIComponent(date)}`),
  monthToDate: (date) =>
    apiFetch(`/api/reports/month-to-date?date=${encodeURIComponent(date)}`),
  monthly: (date) =>
    apiFetch(`/api/reports/monthly?date=${encodeURIComponent(date)}`),
};
