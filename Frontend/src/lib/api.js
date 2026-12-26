export const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';
const TOKEN_KEY = 'pinkpath_token';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  constructor(message, status = 500, code = 'API_ERROR', details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, headers = {}, ...rest } = options;
  const token = getStoredToken();
  const isFormData = body instanceof FormData;

  const finalHeaders = { ...headers };
  if (token) {
    finalHeaders.Authorization = `Bearer ${token}`;
  }
  if (!isFormData && body !== undefined && !finalHeaders['Content-Type']) {
    finalHeaders['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: finalHeaders,
      credentials: 'include',
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
      ...rest,
    });
  } catch {
    throw new ApiError(
      'Unable to reach the PinkPath server. Make sure the backend is running on port 5000.',
      0,
      'NETWORK_ERROR'
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    throw new ApiError(
      data?.message || `Request failed with status ${response.status}`,
      response.status,
      data?.code || 'REQUEST_FAILED',
      data?.details || null
    );
  }

  return data;
}

export function getProtectedFileApiPath(relativePath) {
  if (!relativePath) return null;
  const cleaned = String(relativePath).trim();
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const url = new URL(cleaned);
      const parts = url.pathname.replace(/^\/+/, '').split('/');
      if (parts.length >= 2) {
        return `/files/${encodeURIComponent(parts[parts.length - 2])}/${encodeURIComponent(parts[parts.length - 1])}`;
      }
    } catch {
      return null;
    }
  }
  const normalized = cleaned.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/');
  if (parts.length < 2) return null;
  const filename = parts[parts.length - 1];
  const folder = parts[parts.length - 2];
  return `/files/${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`;
}

export function getLocalFileUrl(relativePath) {
  const apiPath = getProtectedFileApiPath(relativePath);
  if (!apiPath) return null;
  if (/^https?:\/\//i.test(API_BASE)) {
    return `${API_BASE.replace(/\/+$/, '')}${apiPath}`;
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const base = API_BASE.startsWith('/') ? API_BASE : `/${API_BASE}`;
  return `${origin}${base.replace(/\/+$/, '')}${apiPath}`;
}

export async function fetchProtectedFileBlob(relativePath) {
  const fileApiPath = getProtectedFileApiPath(relativePath);
  if (!fileApiPath) {
    throw new ApiError('Invalid file path.', 400, 'INVALID_FILE_PATH');
  }

  const token = getStoredToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const response = await fetch(`${API_BASE}${fileApiPath}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    const errText = await response.json().catch(() => null);
    throw new ApiError(errText?.message || 'Unable to load file.', response.status);
  }

  const blob = await response.blob();
  return { blob, contentType: response.headers.get('content-type') || blob.type };
}

export function formatApiError(err) {
  if (!err) return 'Something went wrong.';
  if (Array.isArray(err.details) && err.details.length > 0) {
    const fields = err.details.map((d) => `${d.field}: ${d.message}`).join(' • ');
    return `${err.message} (${fields})`;
  }
  return err.message || 'Something went wrong.';
}
