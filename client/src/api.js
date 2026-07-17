import { keycloak } from './auth/keycloak.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (keycloak?.token) headers.Authorization = `Bearer ${keycloak.token}`;
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `request failed: ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  me: () => request('/api/me'),
  myChannels: () => request('/api/channels/mine'),
  openChannels: () => request('/api/channels/open'),
  getChannel: (id) => request(`/api/channels/${id}`),
  createChannel: (name, isOpen) =>
    request('/api/channels', { method: 'POST', body: JSON.stringify({ name, isOpen }) }),
  joinChannel: (id) => request(`/api/channels/${id}/join`, { method: 'POST' }),
  joinByFrequency: (frequency) =>
    request('/api/channels/join-by-frequency', {
      method: 'POST',
      body: JSON.stringify({ frequency }),
    }),
  mergeChannels: (id, targetChannelId, name) =>
    request(`/api/channels/${id}/merge`, {
      method: 'POST',
      body: JSON.stringify({ targetChannelId, name }),
    }),
  setPriority: (channelId, userId, isPriority) =>
    request(`/api/channels/${channelId}/members/${userId}/priority`, {
      method: 'PATCH',
      body: JSON.stringify({ isPriority }),
    }),
};
