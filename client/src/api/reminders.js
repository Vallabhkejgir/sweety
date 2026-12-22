import { apiFetch } from './client.js';

export const remindersApi = {
  getMyReminders(options = {}) {
    return apiFetch('/api/reminders', options);
  },
};
