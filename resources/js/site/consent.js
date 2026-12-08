/* Cookie consent (Phase 4): first-party "lh_consent" cookie for 6 months; analytics only after opt-in. */
import { BASE, post, uid } from '../shared/api';

const NAME = 'lh_consent';
const SIX_MONTHS = 60 * 60 * 24 * 182;
const secure = location.protocol === 'https:' ? '; Secure' : '';
const path = '; path=' + (BASE || '/');

export function readConsent() {
  const m = document.cookie.match(/(?:^|;\s*)lh_consent=([^;]*)/);
  if (!m) return null;
  try { return JSON.parse(decodeURIComponent(m[1])); } catch (e) { return null; }
}

export function saveConsent({ analytics, choice, version }) {
  const prev = readConsent();
  const c = { v: version, analytics: !!analytics, ts: Date.now(), id: prev?.id || uid() };
  document.cookie = `${NAME}=${encodeURIComponent(JSON.stringify(c))}; max-age=${SIX_MONTHS}${path}; SameSite=Lax${secure}`;
  post('consent', { choice, analytics: !!analytics, consent_id: c.id }).catch(() => {});
  if (analytics) startAnalytics();
  else stopAnalytics();
  return c;
}

let tracker = null;
export async function startAnalytics() {
  if (tracker) return;
  const m = await import('./track.js');   // loaded only after consent
  tracker = m;
  m.start();
}
export function stopAnalytics() {
  if (tracker) tracker.stop();
  tracker = null;
  // remove analytics cookies right away
  ['lh_vid', 'lh_sid'].forEach(n => { document.cookie = `${n}=; max-age=0${path}; SameSite=Lax${secure}`; });
}
