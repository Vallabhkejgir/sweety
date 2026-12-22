import { apiFetch } from './client.js';

export const readingsApi = {
  list: (params = {}, options = {}) => {
    const search = new URLSearchParams();
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null && val !== '') {
        search.set(key, String(val));
      }
    }
    const qs = search.toString();
    return apiFetch(`/api/readings${qs ? `?${qs}` : ''}`, options);
  },
  create: (payload) =>
    apiFetch('/api/readings', { method: 'POST', body: payload }),
  update: (id, payload) =>
    apiFetch(`/api/readings/${id}`, { method: 'PATCH', body: payload }),
  remove: (id) =>
    apiFetch(`/api/readings/${id}`, { method: 'DELETE' }),
};
