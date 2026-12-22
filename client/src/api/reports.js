import { apiFetch } from './client.js';

export const reportsApi = {
  daily: (date, options = {}) =>
    apiFetch(`/api/reports/daily?date=${encodeURIComponent(date)}`, options),
  monthToDate: (date, options = {}) =>
    apiFetch(`/api/reports/month-to-date?date=${encodeURIComponent(date)}`, options),
  monthly: (date, options = {}) =>
    apiFetch(`/api/reports/monthly?date=${encodeURIComponent(date)}`, options),
};
