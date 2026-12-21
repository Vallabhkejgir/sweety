import { apiFetch } from './client.js';

export const remindersApi = {
  getMyReminders() {
    return apiFetch('/api/reminders');
  },
};
