/* Dashboard building blocks shared by the admin and the member area. */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { asset, bytes, del, post, upload } from './api';
import { useDialog } from './hooks';
import { Icon } from './icons';

/* ---------- Toasts (+ optional sound) ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
let audioCtx = null;
export function ding() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(880, audioCtx.currentTime); o.frequency.setValueAtTime(1320, audioCtx.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.18, audioCtx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.35);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.4);
  } catch (e) { /* no audio */ }
}
export function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const toast = useCallback((msg, kind = 'ok', opts = {}) => {
    const id = Math.random().toString(36).slice(2);
    setList(l => [...l.slice(-4), { id, msg, kind, onClick: opts.onClick }]);
    setTimeout(() => setList(l => l.filter(t => t.id !== id)), opts.ms || (kind === 'live' ? 7000 : 3800));
  }, []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {list.map(t => <div key={t.id} className={`toast ${t.kind}`} onClick={() => { t.onClick?.(); setList(l => l.filter(x => x.id !== t.id)); }}>{t.msg}</div>)}
      </div>
      <DialogHost toast={toast} />
    </ToastCtx.Provider>
  );
}

/* ---------- Dialogs: styled, accessible replacements for window.confirm / alert / prompt ----------
 *   if (!(await confirmDialog({ title, message, confirmLabel: 'Delete', danger: true }))) return;
 *   await alertDialog({ title, message, copy: 'secret to copy' });
 *   const url = await promptDialog({ title, label, placeholder, validate: v => error || '' });   // null = cancelled
 * Shown by <DialogHost/>, which every ToastProvider mounts. Calls made while one is open wait their turn. */
let showDialog = null;
const queue = [];
const openDialog = opts => new Promise(resolve => {
  const item = { ...opts, resolve };
  if (!showDialog) {   // not mounted (should not happen): fall back to the browser's own box
    const text = [opts.title, opts.message].filter(Boolean).join('\n\n');
    return resolve(opts.kind === 'prompt' ? window.prompt(text, opts.value || '') : opts.kind === 'alert' ? (window.alert(text), true) : window.confirm(text));
  }
  queue.push(item);
  if (queue.length === 1) showDialog(item);
});
const asOpts = o => (typeof o === 'string' ? { message: o } : o || {});
export const confirmDialog = o => openDialog({ kind: 'confirm', ...asOpts(o) });
export const alertDialog = o => openDialog({ kind: 'alert', ...asOpts(o) });
export const promptDialog = o => openDialog({ kind: 'prompt', ...asOpts(o) });

function DialogHost({ toast }) {
  const [d, setD] = useState(null);
  const [val, setVal] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    showDialog = item => { setVal(item.value || ''); setErr(''); setD(item); };
    return () => { showDialog = null; };
  }, []);
  const finish = result => {
    const cur = queue.shift();
    cur?.resolve(result);
    setD(null);
    if (queue.length) setTimeout(() => showDialog?.(queue[0]), 60);
  };
  const cancel = () => finish(d?.kind === 'prompt' ? null : d?.kind === 'alert');
  const ref = useDialog(!!d, cancel);
  if (!d) return null;
  const tone = d.danger ? 'danger' : d.tone || (d.kind === 'alert' ? 'info' : d.kind === 'prompt' ? 'info' : 'warn');
  const icon = d.icon || { danger: 'x', warn: 'shield', info: 'shield', ok: 'check' }[tone] || 'shield';
  const ok = () => {
    if (d.kind !== 'prompt') return finish(true);
    const v = val.trim();
    const e = d.required !== false && !v ? 'Please fill this in.' : d.validate?.(v) || '';
    if (e) return setErr(e);
    finish(v);
  };
  const copy = () => navigator.clipboard?.writeText(d.copy).then(() => toast('Copied'), () => toast('Select the text and copy it', 'err'));
  const lines = String(d.message || '').split('\n').filter(x => x.trim() !== '');
  return (
    <div className="modal ui-dialog-wrap" onMouseDown={e => e.target === e.currentTarget && d.kind !== 'alert' && cancel()}>
      <div className={`modal-box ui-dialog ${tone}`} ref={ref} role={d.kind === 'confirm' && d.danger ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="ui-dlg-title" aria-describedby="ui-dlg-body">
        <span className="ud-ic" aria-hidden="true"><Icon name={icon} size={22} /></span>
        <h2 id="ui-dlg-title">{d.title || (d.kind === 'confirm' ? 'Are you sure?' : d.kind === 'prompt' ? 'Enter a value' : 'Notice')}</h2>
        <div id="ui-dlg-body" className="ud-body">
          {lines.map((l, i) => <p key={i}>{l}</p>)}
          {d.details}
          {d.copy && (
            <div className="ud-copy"><code>{d.copy}</code><button type="button" className="btn btn-outline btn-sm" onClick={copy}>Copy</button></div>
          )}
          {d.kind === 'prompt' && (
            <form onSubmit={e => { e.preventDefault(); ok(); }}>
              {d.label && <label className="ud-label" htmlFor="ud-input">{d.label}</label>}
              <input id="ud-input" className={err ? 'invalid' : ''} value={val} placeholder={d.placeholder || ''} autoFocus autoComplete="off" spellCheck={false}
                aria-invalid={!!err} aria-describedby={err ? 'ud-err' : undefined} onChange={e => { setVal(e.target.value); setErr(''); }} />
              {err ? <p id="ud-err" className="ud-err" role="alert">{err}</p> : d.hint && <p className="ud-hint">{d.hint}</p>}
            </form>
          )}
        </div>
        <div className="modal-actions">
          {d.kind !== 'alert' && <button type="button" className="btn btn-ghost" onClick={cancel} autoFocus={d.kind === 'confirm' && d.danger}>{d.cancelLabel || 'Cancel'}</button>}
          <button type="button" className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`} onClick={ok} autoFocus={!(d.kind === 'confirm' && d.danger) && d.kind !== 'prompt'}>
            {d.confirmLabel || (d.kind === 'alert' ? 'OK' : d.kind === 'prompt' ? 'Save' : 'Confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, children, actions, size = '', labelledBy = 'modal-title' }) {
  const ref = useDialog(open, onClose);
  if (!open) return null;
  return (
    <div className="modal" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={`modal-box ${size}`} ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <h2 id={labelledBy}>{title}</h2>
        {children}
        {actions && <div className="modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

/* ---------- Simple fields ---------- */
export const Fld = ({ label, full, hint, children }) => (
  <div className={`fld${full ? ' full' : ''}`}><label><span className="fl">{label}</span>{children}</label>{hint && <div className="hint">{hint}</div>}</div>
);
export function Switch({ checked, onChange, label, ...rest }) {
  return <label className="switch"><input type="checkbox" checked={!!checked} onChange={e => onChange(e.target.checked)} {...rest} /><i />{label}</label>;
}
export const Empty = ({ icon = 'home', children }) => <div className="empty"><Icon name={icon} />{children}</div>;

/* ---------- Pointer-based sortable (mouse + touch + pen) ----------
 * Items render with data-sort-id; start dragging from an element with onPointerDown={start(id)}.
 * onDrop(dragId, targetId, position) where position is 'before' | 'after' | 'inside'. */
export function useSortable({ onDrop, allowInside = () => false, container }) {
  const [drag, setDrag] = useState(null);       // { id, over, pos }
  const st = useRef(null);
  const start = id => e => {
    if (e.button && e.button !== 0) return;
    e.preventDefault();
    st.current = { id, over: null, pos: null };
    setDrag({ id });
    const move = ev => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-sort-id]');
      if (!el || (container?.current && !container.current.contains(el))) return;
      const over = el.dataset.sortId;
      if (over === String(id)) { st.current = { id, over: null, pos: null }; setDrag({ id }); return; }
      const r = el.getBoundingClientRect(), y = (ev.clientY - r.top) / r.height;
      let pos = y < 0.5 ? 'before' : 'after';
      if (allowInside(id, over) && y > 0.3 && y < 0.7) pos = 'inside';
      st.current = { id, over, pos };
      setDrag({ id, over, pos });
      // auto-scroll near the edges
      if (ev.clientY < 70) scrollBy(0, -12); else if (ev.clientY > innerHeight - 70) scrollBy(0, 12);
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      const s = st.current; st.current = null; setDrag(null);
      if (s?.over) onDrop(s.id, s.over, s.pos);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
  const cls = id => {
    if (!drag) return '';
    if (String(drag.id) === String(id)) return ' dragging';
    if (String(drag.over) === String(id)) return drag.pos === 'before' ? ' drop-above' : drag.pos === 'after' ? ' drop-below' : ' drop-inside';
    return '';
  };
  return { start, cls, dragging: !!drag };
}

/** Move an item in an array relative to another. */
export function moveItem(list, dragId, targetId, pos, key = 'id') {
  const arr = [...list];
  const from = arr.findIndex(x => String(x[key]) === String(dragId));
  if (from < 0) return list;
  const [it] = arr.splice(from, 1);
  let to = arr.findIndex(x => String(x[key]) === String(targetId));
  if (to < 0) return list;
  if (pos === 'after') to++;
  arr.splice(to, 0, it);
  return arr;
}

/* ---------- Photo manager: drag-and-drop upload, previews, reorder, cover ---------- */
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export function PhotoManager({ base, images, onChange, max = 12 }) {
  const toast = useToast();
  const [pending, setPending] = useState([]);   // uploads in progress
  const [over, setOver] = useState(false);
  const input = useRef(null);
  const grid = useRef(null);
  const total = images.length + pending.length;

  const add = async files => {
    const list = [...files];
    const room = max - total;
    if (room <= 0) return toast(`You can add up to ${max} photos.`, 'err');
    if (list.length > room) toast(`Only the first ${room} photo(s) were added (max ${max}).`, 'err');
    for (const f of list.slice(0, room)) {
      if (!OK_TYPES.includes(f.type)) { toast(`${f.name}: only JPG, PNG or WebP photos.`, 'err'); continue; }
      if (f.size > 8 * 1024 * 1024) { toast(`${f.name} is ${bytes(f.size)}. Max 8 MB per photo.`, 'err'); continue; }
      const id = Math.random().toString(36).slice(2);
      const preview = URL.createObjectURL(f);
      setPending(p => [...p, { id, preview, progress: 0 }]);
      try {
        const r = await upload(`${base}`, f, { onProgress: v => setPending(p => p.map(x => x.id === id ? { ...x, progress: v } : x)) });
        onChange(r.images);
      } catch (e) {
        toast(`${f.name}: ${e.message}`, 'err');
      } finally {
        URL.revokeObjectURL(preview);
        setPending(p => p.filter(x => x.id !== id));
      }
    }
  };

  const save = async (list, cover) => {
    const prev = images;
    onChange(list.map(i => ({ ...i, is_cover: cover ? i.id === cover : i.is_cover })));
    try { const r = await post(`${base}/order`, { order: list.map(i => i.id), cover: cover || list.find(i => i.is_cover)?.id || list[0]?.id }); onChange(r.images); }
    catch (e) { onChange(prev); toast(e.message, 'err'); }
  };
  const remove = async img => {
    if (!(await confirmDialog({ title: 'Remove this photo?', message: 'It is deleted from the gallery straight away.', confirmLabel: 'Remove photo', danger: true }))) return;
    try { const r = await del(`${base}/${img.id}`); onChange(r.images); } catch (e) { toast(e.message, 'err'); }
  };
  const nudge = (i, d) => { const j = i + d; if (j < 0 || j >= images.length) return; const l = [...images]; [l[i], l[j]] = [l[j], l[i]]; save(l); };
  const { start, cls } = useSortable({ container: grid, onDrop: (a, b, pos) => save(moveItem(images, a, b, pos === 'inside' ? 'before' : pos)) });

  return (
    <div>
      <div className={`drop${over ? ' over' : ''}`} role="button" tabIndex={0} onClick={() => input.current.click()}
        onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current.click())}
        onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
        <Icon name="camera" />
        <b>Drag photos here or tap to choose</b>
        <span className="muted small">JPG, PNG or WebP · up to {max} photos · max 8 MB each · converted to fast WebP automatically</span>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
      </div>
      <p className="muted small" style={{ marginTop: 8 }}>{images.length} / {max} photos. Drag to reorder (or use the arrows). The first photo with the "Cover" label is shown on the website.</p>
      <div className="photos" ref={grid}>
        {images.map((img, i) => (
          <div key={img.id} data-sort-id={img.id} className={`photo${img.is_cover ? ' cover' : ''}${cls(img.id)}`} onPointerDown={e => !e.target.closest('button') && start(img.id)(e)}>
            <img src={asset(img.thumb || img.src)} alt={img.alt || `Photo ${i + 1}`} />
            {img.is_cover ? <span className="badge">Cover</span> : null}
            <span className="num">{i + 1}</span>
            <div className="bar">
              <span style={{ display: 'flex', gap: 4 }}>
                <button type="button" aria-label="Move earlier" onClick={() => nudge(i, -1)} disabled={i === 0}>◀</button>
                <button type="button" aria-label="Move later" onClick={() => nudge(i, 1)} disabled={i === images.length - 1}>▶</button>
              </span>
              {!img.is_cover && <button type="button" onClick={() => save(images, img.id)}>Cover</button>}
              <button type="button" className="rm" aria-label="Remove photo" onClick={() => remove(img)}>✕</button>
            </div>
          </div>
        ))}
        {pending.map(p => (
          <div key={p.id} className="photo" aria-busy="true">
            <img src={p.preview} alt="Uploading" style={{ opacity: .6 }} />
            <div className="prog"><i style={{ width: `${Math.round(p.progress * 100)}%` }} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Live-connection pill. */
export function LivePill({ status }) {
  const label = { live: 'Live', reconnecting: 'Reconnecting', polling: 'Live (polling)', paused: 'Paused', offline: 'Offline', off: 'Offline' }[status] || 'Connecting';
  return <span className={`live ${status === 'live' ? 'on' : status === 'polling' ? 'polling' : ''}`} title="Real-time updates"><i />{label}</span>;
}

/** Run fn(data) for a realtime channel while mounted. */
export function useChannel(rt, channel, fn, deps = []) {
  useEffect(() => rt ? rt.on(channel, fn) : undefined, [rt, channel, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
}
