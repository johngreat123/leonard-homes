/*
 * Visitor analytics (Phase 5) - loaded ONLY after the visitor accepts analytics cookies.
 * Records page views, time on page, scroll depth (25/50/75/100), clicks (property cards, Book a Tour,
 * Enquire, WhatsApp, phone), carousel use, search filters, form starts/submissions, UTM tags and referrer.
 * Anonymous random IDs: lh_vid (visitor, 13 months) and lh_sid (session, 30 min idle).
 * Events are batched and sent with navigator.sendBeacon to /api/track.
 */
import { BASE, uid } from '../shared/api';

const secure = location.protocol === 'https:' ? '; Secure' : '';
const cpath = '; path=' + (BASE || '/');
const getCookie = n => (document.cookie.match(new RegExp('(?:^|;\\s*)' + n + '=([a-f0-9]{32})')) || [])[1];
const setCookie = (n, v, age) => { document.cookie = `${n}=${v}; max-age=${age}${cpath}; SameSite=Lax${secure}`; };

let queue = [], timer = null, running = false, view = null, utm = null, ref = '';
const listeners = [];

function ids() {
  let v = getCookie('lh_vid');
  if (!v) v = uid();
  setCookie('lh_vid', v, 60 * 60 * 24 * 395);
  let s = getCookie('lh_sid');
  if (!s) { s = uid(); sessionStorage.removeItem('lh_utm'); }
  setCookie('lh_sid', s, 60 * 30);             // sliding 30-minute session
  return { v, s };
}

function captureSource() {
  try {
    const saved = JSON.parse(sessionStorage.getItem('lh_utm') || 'null');
    if (saved) { utm = saved.utm; ref = saved.ref; return; }
  } catch (e) { /* ignore */ }
  const q = new URLSearchParams(location.search);
  utm = {};
  ['source', 'medium', 'campaign', 'content', 'term'].forEach(k => { const val = q.get('utm_' + k); if (val) utm[k] = val.slice(0, 150); });
  if (!utm.source && q.get('fbclid')) utm.source = 'facebook';
  if (!utm.source && q.get('gclid')) utm.source = 'google';
  ref = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer.slice(0, 500) : '';
  try { sessionStorage.setItem('lh_utm', JSON.stringify({ utm, ref })); } catch (e) { /* ignore */ }
}

const page = () => location.pathname.replace(BASE, '') + location.search.replace(/([?&])(utm_[^&]+|fbclid=[^&]+|gclid=[^&]+)&?/g, '$1').replace(/[?&]$/, '');

export function push(n, extra = {}) {
  if (!running) return;
  queue.push({ n, p: extra.p || page(), ...extra });
  if (queue.length >= 20) flush();
  else { clearTimeout(timer); timer = setTimeout(flush, 8000); }
}

function flush() {
  clearTimeout(timer);
  if (!queue.length || !running) return;
  const { v, s } = ids();
  const body = JSON.stringify({ js: 1, v, s, ref, utm, e: queue.splice(0, 30) });
  const url = BASE + '/api/track';
  const blob = new Blob([body], { type: 'application/json' });
  if (!(navigator.sendBeacon && navigator.sendBeacon(url, blob))) {
    fetch(url, { method: 'POST', body, keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } }).catch(() => {});
  }
  if (queue.length) flush();
}

/* ---------- Page views, time on page, scroll depth ---------- */
function endView() {
  if (!view) return;
  const active = view.active + (document.hidden ? 0 : Date.now() - view.since);
  push('page_leave', { vk: view.vk, d: Math.round(active / 1000), sc: view.maxScroll, p: view.p });
  view = null;
}
function startView(detail = {}) {
  endView();
  view = { vk: uid(8), p: page(), since: Date.now(), active: 0, maxScroll: 0, marks: new Set() };
  push('page_view', { vk: view.vk, t: document.title.slice(0, 200), pid: detail.propertyId || undefined });
  onScroll();
}
function onScroll() {
  if (!view) return;
  const h = document.documentElement.scrollHeight - innerHeight;
  const pct = h <= 0 ? 100 : Math.min(100, Math.round(scrollY / h * 100));
  view.maxScroll = Math.max(view.maxScroll, pct);
  [25, 50, 75, 100].forEach(m => {
    if (pct >= m && !view.marks.has(m)) { view.marks.add(m); push('scroll', { m: { depth: m } }); }
  });
}
function onVisibility() {
  if (!view) return;
  if (document.hidden) { view.active += Date.now() - view.since; push('page_leave', { vk: view.vk, d: Math.round(view.active / 1000), sc: view.maxScroll, p: view.p }); flush(); }
  else view.since = Date.now();
}

/* ---------- Clicks ---------- */
function onClick(e) {
  const a = e.target.closest('a,button,[data-track]');
  if (!a) return;
  const pid = a.closest('[data-pid]')?.dataset.pid;
  const t = a.dataset.track;
  const hrefv = a.getAttribute?.('href') || '';
  if (t) return push(t, { pid, m: { label: (a.textContent || '').trim().slice(0, 60) } });
  if (hrefv.startsWith('tel:')) return push('click_phone', { pid, m: { number: hrefv.slice(4, 30) } });
  if (/wa\.me|whatsapp\.com/.test(hrefv)) return push('click_whatsapp', { pid });
}

/* ---------- Forms ---------- */
const started = new WeakSet();
function onFocusIn(e) {
  const f = e.target.closest('form[data-form]');
  if (f && !started.has(f)) { started.add(f); push('form_start', { m: { form: f.dataset.form } }); }
}

/* Events dispatched by components: lh:track {n, m, pid}, lh:pageview {propertyId} */
const onCustom = e => push(e.detail.n, { m: e.detail.m, pid: e.detail.pid });
const onPageView = e => startView(e.detail || {});

function on(target, type, fn, opts) { target.addEventListener(type, fn, opts); listeners.push([target, type, fn, opts]); }

export function start() {
  if (running) return;
  running = true;
  ids();
  captureSource();
  on(window, 'lh:track', onCustom);
  on(window, 'lh:pageview', onPageView);
  on(window, 'scroll', onScroll, { passive: true });
  on(document, 'click', onClick, true);
  on(document, 'focusin', onFocusIn);
  on(document, 'visibilitychange', onVisibility);
  on(window, 'pagehide', () => { endView(); flush(); });
  startView(window.__lhPage || {});
}

export function stop() {
  flush();
  running = false;
  listeners.splice(0).forEach(([t, ty, fn, o]) => t.removeEventListener(ty, fn, o));
  queue = []; view = null;
}
