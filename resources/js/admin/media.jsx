/* Media library: every upload becomes WebP (images) or a compressed MP4 + WebP poster (videos, via ffmpeg). */
import { useEffect, useRef, useState } from 'react';
import { asset, bytes, del, get, upload } from '../shared/api';
import { Empty, Modal, confirmDialog, useToast } from '../shared/ui';
import Loading from './Loading';
import { Ic } from './ui';
import { useAdmin } from './context';

function Uploader({ kind = 'image', folder = 'media', onDone, compact }) {
  const toast = useToast();
  const [prog, setProg] = useState(null);
  const [over, setOver] = useState(false);
  const input = useRef(null);
  const send = async files => {
    for (const f of [...files]) {
      const isVid = kind === 'video';
      if (isVid ? !/^video\/(mp4|webm|quicktime|x-m4v)$/.test(f.type) : !/^image\/(jpeg|png|webp)$/.test(f.type)) { toast(`${f.name}: ${isVid ? 'MP4, WebM or MOV only' : 'JPG, PNG or WebP only'}.`, 'err'); continue; }
      if (!isVid && f.size > 8 * 1048576) { toast(`${f.name} is larger than 8 MB.`, 'err'); continue; }
      if (isVid && f.size > 200 * 1048576) { toast(`${f.name} is larger than 200 MB.`, 'err'); continue; }
      setProg({ name: f.name, v: 0 });
      try {
        const r = await upload(isVid ? 'admin/upload-video' : 'admin/upload', f, { field: isVid ? 'video' : 'photo', extra: { folder }, onProgress: v => setProg({ name: f.name, v }) });
        if (isVid) toast(r.compressed ? `Video compressed: ${bytes(r.original_bytes)} → ${bytes(r.bytes)}` : 'Video saved (not compressed: ffmpeg is not installed on the server).', r.compressed ? 'ok' : 'err', { ms: 7000 });
        else toast('Image converted to WebP');
        onDone?.(r);
      } catch (e) { toast(`${f.name}: ${e.message}`, 'err'); }
      setProg(null);
    }
  };
  return (
    <div className={`drop${over ? ' over' : ''}`} role="button" tabIndex={0} style={compact ? { padding: 14 } : undefined}
      onClick={() => !prog && input.current.click()} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current.click())}
      onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); send(e.dataTransfer.files); }}>
      {prog ? <><b>{prog.v < 1 ? `Uploading ${Math.round(prog.v * 100)}%` : kind === 'video' ? 'Compressing video… this can take a minute' : 'Converting to WebP…'}</b><span className="muted small">{prog.name}</span></>
        : <><Ic n={kind === 'video' ? 'video' : 'upload'} /><b>{compact ? 'Upload' : `Drop ${kind === 'video' ? 'a video' : 'images'} here or click to upload`}</b>
          {!compact && <span className="muted small">{kind === 'video' ? 'MP4, WebM or MOV · compressed to web-ready MP4 (max 1280px)' : 'JPG, PNG or WebP · max 8 MB · saved as WebP + thumbnail'}</span>}</>}
      <input ref={input} type="file" hidden multiple={kind !== 'video'} accept={kind === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/jpeg,image/png,image/webp'} onChange={e => { send(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

function Library({ kind, onPick, selected, reloadKey }) {
  const [d, setD] = useState(null);
  const toast = useToast();
  const { user } = useAdmin();
  const load = () => get('admin/media' + (kind ? '?kind=' + kind : '')).then(setD).catch(e => toast(e.message, 'err'));
  useEffect(() => { load(); }, [kind, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = async m => {
    if (!(await confirmDialog({ title: 'Delete this file?', message: 'Pages, slides or menus that still use it will show a broken image. This cannot be undone.', confirmLabel: 'Delete file', danger: true }))) return;
    try { await del('admin/media/' + m.id); load(); } catch (e) { toast(e.message, 'err'); }
  };
  if (!d) return <Loading bare rows={3} />;
  return (
    <>
      {kind !== 'image' && !d.ffmpeg && <div className="note">Video compression is off: ffmpeg.exe was not found. Put a Windows build of ffmpeg in <code>ffmpeg-9.1\bin\ffmpeg.exe</code> (or set FFMPEG_PATH in .env). Until then videos must be under 25 MB.</div>}
      {!d.rows.length ? <Empty icon="image">No files yet.</Empty> : (
        <div className="media-grid">
          {d.rows.map(m => (
            <div key={m.id} className={`media-item${selected === m.path ? ' sel' : ''}`} role={onPick ? 'button' : undefined} tabIndex={onPick ? 0 : undefined}
              onClick={() => onPick?.(m)} onKeyDown={e => onPick && e.key === 'Enter' && onPick(m)}>
              <div className="im">{m.kind === 'video' ? (m.thumb_url ? <img src={m.thumb_url} alt="" loading="lazy" /> : <Ic n="video" />) : <img src={m.thumb_url || m.url} alt="" loading="lazy" />}</div>
              <div className="meta">
                <span>{m.kind === 'video' ? (m.compressed ? 'MP4 · compressed' : 'Video') : 'WebP'} · {bytes(m.bytes)}</span>
                {!onPick && user.role !== 'agent' && <button className="icon-btn del" aria-label="Delete" onClick={e => { e.stopPropagation(); remove(m); }}><Ic n="trash" /></button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function MediaView() {
  const [kind, setKind] = useState('image');
  const [k, setK] = useState(0);
  const { rt } = useAdmin();
  useEffect(() => rt?.on('media', () => setK(x => x + 1)), [rt]);
  return (
    <div className="card panel">
      <div className="panel-head"><div><h2>Media library</h2><p>Images are converted to WebP; videos are compressed to web-ready MP4.</p></div>
        <div className="seg">{['image', 'video'].map(x => <button key={x} aria-pressed={kind === x} onClick={() => setKind(x)}>{x === 'image' ? 'Images' : 'Videos'}</button>)}</div></div>
      <Uploader kind={kind} onDone={() => setK(x => x + 1)} />
      <div style={{ height: 16 }} />
      <Library kind={kind} reloadKey={k} />
    </div>
  );
}

/** Image field: preview + upload + choose from library + paste URL. value = 'uploads/...' or https URL. */
export function ImageField({ value, onChange, folder = 'media', label = 'Image' }) {
  const [open, setOpen] = useState(false);
  const [k, setK] = useState(0);
  return (
    <div>
      <div className="pick">
        {value ? <img className="pv" src={asset(value)} alt="" /> : <div className="pv" style={{ display: 'grid', placeItems: 'center' }}><Ic n="image" /></div>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}><Ic n="image" />{value ? 'Change' : 'Choose'}</button>
        {value && <button type="button" className="btn btn-outline btn-sm" onClick={() => onChange('')}>Remove</button>}
      </div>
      <input style={{ marginTop: 8 }} value={value || ''} onChange={e => onChange(e.target.value)} placeholder="…or paste an https:// image link" aria-label={`${label} link`} />
      <Modal open={open} onClose={() => setOpen(false)} title={`Choose ${label.toLowerCase()}`} size="lg" labelledBy="pick-img"
        actions={<button className="btn btn-ghost" onClick={() => setOpen(false)}>Close</button>}>
        <Uploader kind="image" folder={folder} compact onDone={r => { onChange(r.path); setOpen(false); setK(x => x + 1); }} />
        <div style={{ height: 14 }} />
        <Library kind="image" selected={value} reloadKey={k} onPick={m => { onChange(m.path); setOpen(false); }} />
      </Modal>
    </div>
  );
}

/** Video field: upload (compressed) or choose from library. Calls onChange(path, posterPath). */
export function VideoField({ value, poster, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="pick">
        {value ? <video className="pv" src={asset(value)} poster={poster ? asset(poster) : undefined} muted preload="none" /> : <div className="pv" style={{ display: 'grid', placeItems: 'center' }}><Ic n="video" /></div>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}><Ic n="video" />{value ? 'Change video' : 'Add video'}</button>
        {value && <button type="button" className="btn btn-outline btn-sm" onClick={() => onChange('', '')}>Remove</button>}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Choose a video" size="lg" labelledBy="pick-vid" actions={<button className="btn btn-ghost" onClick={() => setOpen(false)}>Close</button>}>
        <Uploader kind="video" onDone={r => { onChange(r.path, r.poster || ''); setOpen(false); }} />
        <div style={{ height: 14 }} />
        <Library kind="video" selected={value} onPick={m => { onChange(m.path, m.thumb || ''); setOpen(false); }} />
      </Modal>
    </div>
  );
}
