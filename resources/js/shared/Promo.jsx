/* Promotional popup (website + member dashboard) and its card (also used as the live preview in the admin). */
import './promo.css';
import { useEffect, useRef, useState } from 'react';
import { BASE, api, get } from './api';

const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const href = u => !u ? '#' : u.startsWith('/') ? BASE + u : u;

/** Image slideshow + text + button. */
export function PromoCard({ promo, onClose, onCta, preview = false }) {
  const imgs = promo.images || [];
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => setI(0), [imgs.length]);
  useEffect(() => {
    if (imgs.length < 2 || paused || reduce()) return;
    const t = setInterval(() => setI(x => (x + 1) % imgs.length), 3800);
    return () => clearInterval(t);
  }, [imgs.length, paused]);
  const ext = promo.button_url && /^https?:/i.test(promo.button_url);
  return (
    <div className={`promo-card${imgs.length ? '' : ' no-img'}`} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      {onClose && <button type="button" className="promo-x" onClick={onClose} aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button>}
      {imgs.length > 0 && (
        <div className="promo-media" aria-roledescription="carousel" aria-label="Promotion images">
          {imgs.map((src, n) => <img key={src + n} src={src} alt="" className={n === i ? 'on' : ''} loading={n === 0 ? 'eager' : 'lazy'} aria-hidden={n !== i} />)}
          {imgs.length > 1 && (
            <div className="promo-dots" role="tablist" aria-label="Choose image">
              {imgs.map((_, n) => <button key={n} type="button" role="tab" aria-selected={n === i} aria-label={`Image ${n + 1} of ${imgs.length}`} onClick={() => setI(n)} />)}
            </div>
          )}
        </div>
      )}
      <div className="promo-body">
        <h2 id="promo-title">{promo.title || 'Promotion title'}</h2>
        {promo.description && <div className="promo-text" dangerouslySetInnerHTML={{ __html: promo.description }} />}
        {promo.button_label && (
          <a className="promo-cta" href={preview ? undefined : href(promo.button_url)} onClick={onCta} target={ext ? '_blank' : undefined} rel={ext ? 'noopener' : undefined}>
            {promo.button_label}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </a>
        )}
      </div>
    </div>
  );
}

/* ---------- When to show: per promotion version, stored in this browser only ---------- */
const store = (kind) => { try { return kind === 'session' ? sessionStorage : localStorage; } catch (e) { return null; } };
const seenKey = p => `lh_promo_${p.id}_${p.version}`;
function due(p) {
  if (p.frequency === 'always') return true;
  const s = store(p.frequency);
  let v = null;
  try { v = s?.getItem(seenKey(p)); } catch (e) { /* storage blocked */ }
  if (!v) return true;
  if (p.frequency === 'daily') return Date.now() - +v > 20 * 3600e3;
  return false; // once / session
}
function markSeen(p) {
  if (p.frequency === 'always') return;
  try { store(p.frequency)?.setItem(seenKey(p), String(Date.now())); } catch (e) { /* ignore */ }
}
const beacon = (p, type) => api(`promotions/${p.id}/event`, { method: 'POST', body: { type }, keepalive: true }).catch(() => {});

/** Fetches live promotions for this place and shows the first one that is due, after its delay. */
export default function PromoPopup({ place = 'site', skip = false }) {
  const [promo, setPromo] = useState(null);
  const [open, setOpen] = useState(false);
  const closeBtn = useRef(null);
  const lastFocus = useRef(null);

  useEffect(() => {
    if (skip) return;
    let timer, alive = true;
    get(`promotions?place=${place}`, { keepCsrf: true }).then(r => {
      const p = (r.rows || []).find(due);
      if (!p || !alive) return;
      timer = setTimeout(() => {
        // Don't interrupt: wait while another dialog (cookie banner, tour form, search) is open
        const tryOpen = () => {
          if (!alive) return;
          if (document.querySelector('[role="dialog"][aria-modal="true"], .cookie[role="dialog"]')) return void (timer = setTimeout(tryOpen, 4000));
          lastFocus.current = document.activeElement;
          setPromo(p); setOpen(true); markSeen(p); beacon(p, 'view');
        };
        tryOpen();
      }, Math.max(0, p.delay) * 1000);
    }).catch(() => {});
    return () => { alive = false; clearTimeout(timer); };
  }, [place, skip]);

  useEffect(() => {
    if (!open) return;
    closeBtn.current?.focus();
    const key = e => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { // keep focus inside the popup
        const f = [...document.querySelectorAll('.promo-pop button, .promo-pop a[href]')];
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { if (promo) beacon(promo, 'close'); setOpen(false); lastFocus.current?.focus?.(); };
  if (!open || !promo) return null;
  return (
    <div className="promo-pop" onMouseDown={e => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" aria-labelledby="promo-title" ref={el => { closeBtn.current = el?.querySelector('.promo-x'); }}>
        <PromoCard promo={promo} onClose={close} onCta={() => { beacon(promo, 'click'); setOpen(false); }} />
      </div>
    </div>
  );
}
