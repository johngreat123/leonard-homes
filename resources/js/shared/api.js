/* Leonards Homes - API client shared by the website, member area and admin. */
const meta = n => document.querySelector(`meta[name="${n}"]`)?.content || '';

export const BASE = meta('lh-base');            // e.g. "/leonards" on XAMPP, "" on a live domain
let csrf = meta('csrf-token');

export const setCsrf = t => { if (t) csrf = t; };
/** App path -> real URL ("/about" -> "/leonards/about"). */
export const href = p => (!p ? BASE + '/' : /^(https?:|mailto:|tel:|#)/.test(p) ? p : BASE + (p.startsWith('/') ? p : '/' + p));
/** Stored image/video path ("uploads/..." or full URL) -> URL. */
export const asset = p => (!p ? '' : /^(https?:|blob:|data:)/.test(p) ? p : BASE + '/' + String(p).replace(/^\//, ''));

export class ApiError extends Error {
  constructor(msg, status, data) { super(msg); this.status = status; this.data = data; }
}

export async function api(path, { method = 'GET', body, signal, keepalive, keepCsrf } = {}) {
  const headers = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
  if (method !== 'GET') headers['X-CSRF-TOKEN'] = csrf;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`${BASE}/api/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin', signal, keepalive });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError('No connection. Please check your internet and try again.', 0);
  }
  const data = await res.json().catch(() => ({}));
  // keepCsrf: a public endpoint called from the admin/member area returns a token for a different session
  if (data && data.csrf && !keepCsrf) csrf = data.csrf;
  if (!res.ok) throw new ApiError(data.error || 'Something went wrong. Please try again.', res.status, data);
  return data;
}

export const get = (p, o) => api(p, o);
export const post = (p, body) => api(p, { method: 'POST', body: body ?? {} });
export const put = (p, body) => api(p, { method: 'PUT', body });
export const del = p => api(p, { method: 'DELETE' });

/** File upload with progress (XHR). onProgress(0..1). */
export function upload(path, file, { field = 'photo', extra = {}, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append(field, file);
    Object.entries(extra).forEach(([k, v]) => fd.append(k, v));
    const x = new XMLHttpRequest();
    x.open('POST', `${BASE}/api/${path}`);
    x.setRequestHeader('X-CSRF-TOKEN', csrf);
    x.setRequestHeader('Accept', 'application/json');
    x.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    x.withCredentials = true;
    if (onProgress) x.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => {
      let d = {};
      try { d = JSON.parse(x.responseText); } catch (e) { /* not JSON */ }
      if (x.status === 413) return reject(new ApiError('That file is larger than the server allows.', 413));
      x.status >= 200 && x.status < 300 ? resolve(d) : reject(new ApiError(d.error || 'Upload failed.', x.status, d));
    };
    x.onerror = () => reject(new ApiError('Upload failed. Check your connection.', 0));
    x.send(fd);
  });
}

/* ---------- Formatting ---------- */
export const money = (n, type) => (n === null || n === undefined || n === '' ? 'Price on request'
  : 'GHS ' + Number(n).toLocaleString('en-GH', { maximumFractionDigits: 0 }) + (type === 'rent' ? ' /month' : type === 'airbnb' ? ' /night' : ''));
export const TYPE_LABEL = { sale: 'For Sale', rent: 'For Rent', airbnb: 'Airbnb', land: 'Land' };
export const STATUS_LABEL = { available: 'Available', reserved: 'Reserved', sold: 'Sold', rented: 'Rented', hidden: 'Hidden' };
export const ago = d => {
  if (!d) return '';
  const s = Math.max(1, (Date.now() - new Date(String(d).replace(' ', 'T')).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  return Math.floor(s / 86400) + ' d ago';
};
export const fmtDate = d => (d ? new Date(String(d).replace(' ', 'T')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const bytes = n => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
export const uid = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
