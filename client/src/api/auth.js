import { apiFetch } from './client.js';

export const authApi = {
  me: () => apiFetch('/api/auth/me'),
  register: (payload) =>
    apiFetch('/api/auth/register', { method: 'POST', body: payload }),
  login: (payload) =>
    apiFetch('/api/auth/login', { method: 'POST', body: payload }),
  logout: () => apiFetch('/api/auth/logout', { method: 'POST' }),
};
