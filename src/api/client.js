const API_BASE = import.meta.env.VITE_API_BASE || 'http://127.0.0.1:4000/api';
const TOKEN_KEY = 'referrallink_token';
const USER_KEY = 'referrallink_user';

function sessionStore() {
  return window.sessionStorage;
}

export function getToken() {
  return sessionStore().getItem(TOKEN_KEY);
}

export function setSession(token, user) {
  sessionStore().setItem(TOKEN_KEY, token);
  sessionStore().setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  sessionStore().removeItem(TOKEN_KEY);
  sessionStore().removeItem(USER_KEY);
}

export function getStoredUser() {
  const raw = sessionStore().getItem(USER_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    clearSession();
    return null;
  }
}

export async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.message || 'Request failed');
  }

  return payload;
}
