import { useEffect, useMemo, useRef, useState } from 'react';
import { ago, asset, del, get, money, post } from '../shared/api';
import { Empty, Fld, Modal, PhotoManager, Switch, alertDialog, confirmDialog, useToast } from '../shared/ui';
import Loading from './Loading';
import { Ic, TableSearch, matchRow } from './ui';
import { ImageField, VideoField } from './media';
import Reschedule from './Reschedule';
import HandlersModal from './Handlers';
import { LEAD_STATUS, ROLE_LABEL, SECTIONS, TOUR_STATUS, can } from './sections';
import { ExportPayments, FeeButton, PayBadge, PaymentDialog, PaymentHistory } from './TourFee';

/** Booking-fee badge + amount + who chose what (pay now / on arrival). */
export const payLabel = r => <PayBadge r={r} />;
import { useAdmin, useEditedBy, useLive } from './context';

/** Owner leads (Sell / let your property form): structured details. */
export const ownerDetails = r => { try { return r.details ? JSON.parse(r.details) : null; } catch (e) { return null; } };
const ownerSummary = r => { const d = ownerDetails(r); if (!d) return r.property || ''; return [d.property_type, d.location, d.bedrooms != null ? d.bedrooms + ' bed' : '', d.expected_price ? 'GH₵ ' + Number(d.expected_price).toLocaleString('en-GH') : '', d.best_time && d.best_time !== 'Any time' ? 'call ' + d.best_time.toLowerCase() : ''].filter(Boolean).join(' · '); };
/** Owner of a member-listed property (staff only): Leonards Homes contacts the owner, never the buyer. */
const ownerLine = r => r.owner_name ? <div className="s owner-line" title="Property owner: contact them through Leonards Homes only">Owner: {r.owner_name}{r.owner_phone ? <> · <a href={`tel:${r.owner_phone}`}>{r.owner_phone}</a></> : ''}</div> : null;
const tag = (v, cls = v) => <span className={`tag ${cls || ''}`}>{String(v ?? '').replace(/_/g, ' ')}</span>;
const contact = r => <><div className="t">{r.name}</div><div className="s">{r.phone ? <a href={`tel:${r.phone}`}>{r.phone}</a> : ''}{r.email ? ' · ' + r.email : ''}</div></>;

export const COLUMNS = {
  leads: [['Name', contact], ['Interest', r => r.lead_type === 'owner' ? <><span className="tag owner-tag">Owner</span> {ownerDetails(r)?.service || r.interest}<div className="s">{ownerSummary(r)}</div></> : r.interest], ['Property', r => <>{r.property || '—'}{ownerLine(r)}</>], ['Status', 'status'], ['Assigned', 'assign'], ['Received', r => <span className="s" title={r.created_at}>{ago(r.created_at)}</span>]],
  tours: [['Name', r => <>{contact(r)}{r.booked_by && <div className="s"><span className="tag viewing" title="Booked while signed in: they see updates in their account">member</span></div>}</>], ['Property', r => <>{r.property_title || '—'}{ownerLine(r)}</>],
    ['When', r => <><div className="t">{r.tour_date} · {r.time_slot}</div><div className="s">{r.tour_type === 'video' ? 'Video call' : 'In person'}</div>
      {r.prev_tour_date && <div className="moved-tag" title={r.reschedule_reason || ''}><Ic n="calendar" />moved from {r.prev_tour_date} {r.prev_time_slot}</div>}</>],
    ['Status', 'status'], ['Booking fee', 'pay'], ['Agent', 'assign'], ['Requested', r => <span className="s">{ago(r.created_at)}</span>]],
  properties: [['', r => <img className="thumb" src={r.cover_thumb || ''} alt="" loading="lazy" />], ['Property', r => <><div className="t">{r.title}</div><div className="s">{r.location}</div></>],
    ['Type', r => tag(r.type)], ['Price', r => money(r.price, r.type)], ['Status', r => tag(r.status)],
    ['Posted by', r => r.posted_by === 'member' ? <>{tag('member')} <span className="s">{r.member_name}</span></> : tag('staff')],
    ['Handler', r => r.handler_name ? <span className="t">{r.handler_name}</span> : <span className="tag warn">none</span>],
    ['Review', 'review'], ['Views', r => <span title="Views on the website">{Number(r.views || 0).toLocaleString()}</span>], ['Video', r => r.youtube ? <span className="tag ok">YouTube</span> : r.video ? <span className="tag ok">photo video</span> : <span className="tag warn">no video</span>], ['Home', r => +r.featured ? <Ic n="check" /> : '']],
  members: [['Member', r => <><div className="t">{r.name}</div><div className="s">{r.email}</div></>], ['Phone', r => r.phone], ['Type', r => tag(r.type, 'viewing')],
    ['Listings', r => r.listings], ['Verified', r => +r.verified ? tag('verified', 'ok') : '—'], ['Active', r => +r.active ? <Ic n="check" /> : tag('blocked', 'bad')], ['Joined', r => <span className="s">{ago(r.created_at)}</span>]],
  users: [['User', r => <><div className="t">{r.name}</div><div className="s">{r.email}</div></>], ['Role', r => tag(ROLE_LABEL[r.role] || r.role, 'viewing')], ['Active', r => +r.active ? <Ic n="check" /> : tag('inactive', 'bad')]],
  slides: [['', r => <img className="thumb" src={asset(r.image)} alt="" loading="lazy" />], ['Slide', r => <><div className="t">{r.title}</div><div className="s">{r.button_label} {r.button_url}</div></>], ['Order', r => r.sort_order], ['Visible', 'active']],
  developments: [['', r => <img className="thumb" src={asset(r.image)} alt="" loading="lazy" />], ['Project', r => <div className="t">{r.name}</div>], ['Category', r => r.category], ['Visible', 'active']],
  services: [['Service', r => <><div className="t">{r.title}</div><div className="s">{r.description}</div></>], ['Icon', r => r.icon], ['Visible', 'active']],
  team: [['', r => <img className="avatar-img" src={asset(r.photo)} alt="" loading="lazy" />], ['Name', r => <><div className="t">{r.name}</div><div className="s">{r.role}</div></>], ['Visible', 'active']],
  values: [['Value', r => <><div className="t">{r.title}</div><div className="s">{r.description}</div></>], ['Order', r => r.sort_order]],
  methods: [['', r => <img className="thumb" src={asset(r.image)} alt="" style={{ objectFit: 'contain' }} loading="lazy" />], ['Capability', r => <><div className="t">{r.title}</div><div className="s">{r.description}</div></>]],
};
const FILTERS = {
  leads: [['all', 'All', () => true], ['owners', 'Owners', r => r.lead_type === 'owner'], ['buyers', 'Buyers & tenants', r => r.lead_type !== 'owner'], ...LEAD_STATUS.map(s => [s, s, r => r.status === s])],
  tours: [['all', 'All', () => true], ['upcoming', 'Upcoming', r => ['requested', 'confirmed'].includes(r.status) && r.tour_date >= new Date().toISOString().slice(0, 10)], ...TOUR_STATUS.map(s => [s, s.replace('_', ' '), r => r.status === s]),
    ['pay_paid', '✓ Paid', r => r.payment_status === 'paid'], ['pay_unpaid', 'Unpaid', r => r.payment_status === 'unpaid'],
    ['pay_pending', 'Pending', r => r.payment_status === 'pending'], ['pay_failed', 'Failed', r => r.payment_status === 'failed']],
  properties: [['all', 'All', () => true], ['available', 'Available', r => r.status === 'available'], ['closed', 'Sold / rented', r => ['sold', 'rented'].includes(r.status)], ['member', 'By members', r => r.posted_by === 'member'], ['nohandler', 'No handler', r => !r.handler_id && r.status !== 'hidden' && (r.posted_by === 'staff' || r.review_status === 'approved')], ['novideo', 'Needs a video', r => !r.video && !r.youtube && r.status !== 'hidden'], ['hidden', 'Hidden', r => r.status === 'hidden' || r.review_status !== 'approved']],
};

/* ---------- Photo video: the listing's photos turned into an MP4 with ffmpeg ---------- */
export function PhotoVideo({ id, video, photos, onMade }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try { const r = await post(`admin/properties/${id}/slideshow`, {}); onMade?.(r.video); toast(`Video made from ${r.photos} photos (${r.seconds} s)`); }
    catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  return (
    <div className="card" style={{ marginTop: 14, padding: 14, boxShadow: 'none' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Ic n="video" />
        <div style={{ flex: 1, minWidth: 200 }}>
          <b>Photo video</b>
          <div className="s">{video ? 'Made from the photos and shown on the property page. It is re-made automatically when photos change.' : 'Turn the photos into a short video with smooth transitions (needs at least 2 photos).'}</div>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={make} disabled={busy || photos < 2}>
          <Ic n="refresh" />{busy ? 'Making video… (up to a minute)' : video ? 'Re-make video' : 'Make video from photos'}</button>
      </div>
      {video && <video src={asset(video)} controls muted playsInline preload="metadata" style={{ width: '100%', maxHeight: 280, borderRadius: 10, marginTop: 12, background: '#000' }} />}
    </div>
  );
}

/* ---------- Owner contact (member listings): the company contacts the owner, buyers never do ---------- */
function OwnerContact({ row }) {
  const wa = String(row.member_phone || '').replace(/\D/g, '').replace(/^0/, '233');
  const msg = encodeURIComponent(`Hello ${row.member_name || ''}, this is Leonards Homes about your property "${row.title}".`);
  return (
    <div className="owner-box">
      <div className="ob-who"><span className="ob-av">{(row.member_name || '?')[0].toUpperCase()}</span>
        <div><small>Property owner (member) · review: {String(row.review_status).replace('_', ' ')}</small><b>{row.member_name}</b>
          <div className="s">{row.member_phone || row.member_email
            ? <>{row.member_phone || 'No phone'}{row.member_email ? ` · ${row.member_email}` : ''}</>
            : 'Contact details are shown only to this property’s handler and managers.'}</div></div></div>
      <div className="ob-acts">
        {row.member_phone && <a className="btn btn-outline btn-sm" href={`tel:${row.member_phone}`}><Ic n="phone" />Call</a>}
        {wa && <a className="btn btn-ok btn-sm" href={`https://wa.me/${wa}?text=${msg}`} target="_blank" rel="noopener">WhatsApp</a>}
        {row.member_email && <a className="btn btn-ghost btn-sm" href={`mailto:${row.member_email}`}><Ic n="mail" />Email</a>}
      </div>
      <p className="s ob-note">Only Leonards Homes contacts the owner. Buyers' details stay with the sales team and are never passed to the owner.</p>
    </div>
  );
}

/* ---------- Record form (modal) ---------- */
function RecordForm({ entity, row, onClose, onSaved }) {
  const sec = SECTIONS[entity];
  const { user, staff } = useAdmin();
  const toast = useToast();
  const [data, setData] = useState(() => {
    const d = { ...row };
    if (d.youtube && /^[\w-]{11}$/.test(d.youtube)) d.youtube = `https://youtu.be/${d.youtube}`;
    if (typeof d.features === 'string' && d.features.startsWith('[')) { try { d.features = JSON.parse(d.features).join('\n'); } catch (e) { /* keep */ } }
    sec.fields.forEach(([k, , type]) => { if (d[k] === undefined || d[k] === null) d[k] = type === 'switch' ? (['active', 'visible'].includes(k) ? 1 : 0) : ''; });
    return d;
  });
  const [images, setImages] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editedBy, clearEdited] = useEditedBy(entity, row.id);
  useEffect(() => { if (entity === 'properties' && row.id) get(`admin/properties/${row.id}/photos`).then(r => setImages(r.images)).catch(() => setImages([])); }, [entity, row.id]);
  const set = (k, v) => setData(d => ({ ...d, [k]: v }));

  const save = async e => {
    e.preventDefault();
    setBusy(true);
    const out = {};
    sec.fields.forEach(([k]) => { out[k] = data[k]; });
    if (row.id) out.id = row.id;
    if (out.price === '') out.price = null;
    if (entity === 'tours' && !out.payment_status) delete out.payment_status;
    if (entity === 'users' && !out.role) out.role = 'agent';
    try {
      const r = await post(`admin/e/${entity}`, { data: out });
      toast('Saved');
      if (r.temp_password) alertDialog({ title: 'User created', message: `Temporary password for ${data.name || 'the new user'}. Share it privately and ask them to change it after logging in. It is not shown again.`, copy: r.temp_password, tone: 'ok', icon: 'key', confirmLabel: 'Done' });
      // A new property stays open so photos can be added straight away
      if (entity === 'properties' && !row.id) { setBusy(false); toast('Now add photos below'); return onSaved(r.row, true, true); }
      onSaved(r.row, !row.id);
      onClose();
    } catch (ex) { toast(ex.message, 'err'); }
    setBusy(false);
  };

  const field = ([k, label, type = 'text', opts, req]) => {
    const full = ['textarea', 'image', 'video'].includes(type);
    if (entity === 'users' && k === 'role' && !can(user, 'users')) return null;
    if (entity === 'users' && k === 'role') {
      // The developer role is hidden from everyone but the developer; only Super Admins / developer create Super Admins
      opts = [...(user.developer ? ['developer'] : []), ...opts.filter(o => o !== 'super_admin' || user.developer || user.role === 'super_admin')];
      return <Fld key={k} label={label}><select value={data[k] || 'agent'} onChange={e => set(k, e.target.value)}>{opts.map(o => <option key={o} value={o}>{ROLE_LABEL[o] || o}</option>)}</select></Fld>;
    }
    if (entity === 'tours' && k === 'payment_status' && !row.id) return null;
    if (entity === 'properties' && k === 'review_status' && row.posted_by !== 'member') return null;
    if (entity === 'properties' && k === 'handler_id' && user.role === 'agent') return null;
    let input;
    if (type === 'select') input = <select value={data[k] ?? ''} onChange={e => set(k, e.target.value)}>{opts.map(o => <option key={o} value={o}>{o === '' ? '—' : String(o).replace(/_/g, ' ')}</option>)}</select>;
    else if (type === 'textarea') input = <textarea value={data[k] ?? ''} onChange={e => set(k, e.target.value)} rows={k === 'description' ? 6 : 4} />;
    else if (type === 'switch') return <div key={k} className="fld"><span className="fl">&nbsp;</span><Switch checked={+data[k]} onChange={v => set(k, v ? 1 : 0)} label={label} /></div>;
    else if (type === 'image') input = <ImageField value={data[k]} onChange={v => set(k, v)} label={label} folder={entity === 'team' ? 'team' : entity === 'slides' ? 'slides' : 'media'} />;
    else if (type === 'video') input = <VideoField value={data[k]} poster={data.video_poster} onChange={(v, p) => setData(d => ({ ...d, [k]: v, video_poster: p }))} />;
    else if (type === 'staff') {
      const agentSelf = user.role === 'agent';
      input = <select value={data[k] ?? ''} onChange={e => set(k, e.target.value)}>
        <option value="">Unassigned</option>
        {staff.filter(s => !agentSelf || s.id === user.id).map(s => <option key={s.id} value={s.id}>{s.name} ({s.role.replace('_', ' ')})</option>)}
      </select>;
    }
    else input = <input type={type} value={data[k] ?? ''} onChange={e => set(k, e.target.value)} required={req} step={type === 'number' ? 'any' : undefined} />;
    return <Fld key={k} label={label} full={full}>{input}</Fld>;
  };

  return (
    <Modal open onClose={onClose} title={(row.id ? 'Edit ' : 'Add ') + sec.one} size={entity === 'properties' ? 'lg' : ''}>
      <form onSubmit={save}>
        {editedBy && <div className="presence" role="status">Edited by {editedBy.name} just now. <button type="button" className="btn btn-sm btn-ghost" onClick={() => { if (editedBy.row) setData(d => ({ ...d, ...editedBy.row })); clearEdited(); }}>Load their changes</button></div>}
        {entity === 'leads' && row.lead_type === 'owner' && ownerDetails(row) && <div className="note info owner-note"><Ic n="home" /><div><b>Owner lead: {ownerDetails(row).service}</b><div>{ownerSummary(row)}</div></div></div>}
        {entity === 'properties' && row.posted_by === 'member' && <OwnerContact row={row} />}
        <div className="form-grid">{sec.fields.map(field)}</div>
        {entity === 'properties' && (
          <div style={{ marginTop: 18 }}>
            <h3 style={{ fontSize: '1rem', marginBottom: 10 }}>Photo gallery</h3>
            {row.id ? (images ? <PhotoManager base={`admin/properties/${row.id}/photos`} images={images} onChange={setImages} /> : <p className="muted">Loading photos…</p>)
              : <p className="note info">Save the property first, then add up to 12 photos here.</p>}
            {row.id && <PhotoVideo id={row.id} video={data.video} photos={images?.length || 0} onMade={v => setData(d => ({ ...d, video: v }))} />}
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{row.id ? 'Close' : 'Cancel'}</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Status as icon buttons (one click to change) ---------- */
const STATUS_IC = { new: 'sparkle', contacted: 'call', viewing: 'calendar', closed: 'check', lost: 'x',
  requested: 'clock', confirmed: 'check', completed: 'flag', cancelled: 'x', no_show: 'eyeoff' };
const STATUS_TIP = { new: 'New', contacted: 'Contacted', viewing: 'Viewing booked', closed: 'Closed (won)', lost: 'Lost',
  requested: 'Requested', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No show' };
/** Changes that tell the customer or end the deal ask first, so a stray click can't do it. */
const ASK = { lost: 'Mark this lead as lost?', cancelled: 'Cancel this tour?', no_show: 'Mark this tour as a no-show?' };

function StatusIcons({ row, opts, disabled, onPick }) {
  if (disabled) return tag(row.status);
  return (
    <div className="st-cell">
      <div className="st-icons" role="group" aria-label={`Status: ${STATUS_TIP[row.status] || row.status}`}>
        {opts.map(s => (
          <button key={s} type="button" className={`st-btn st-${s}`} aria-pressed={row.status === s} title={STATUS_TIP[s] || s}
            aria-label={`${row.status === s ? 'Status is' : 'Mark as'} ${STATUS_TIP[s] || s}`} onClick={() => row.status !== s && onPick(s)}><Ic n={STATUS_IC[s] || 'check'} /></button>
        ))}
      </div>
      <span className={`st-label st-${row.status}`}>{STATUS_TIP[row.status] || String(row.status).replace(/_/g, ' ')}</span>
    </div>
  );
}

/* ---------- Tour: payment history in the View modal (reloads when the status changes live) ---------- */
function TourPayments({ id, status }) {
  const [d, setD] = useState(null);
  useEffect(() => { get(`admin/tours/${id}/payments`).then(setD).catch(() => setD({ rows: [] })); }, [id, status]);
  return (
    <div className="vr-pay">
      <h3 className="pay-dlg-h">Payment history{d?.receipt_url && <a className="btn btn-ghost btn-sm" href={d.receipt_url} target="_blank" rel="noopener"><Ic n="file" />Receipt</a>}</h3>
      <PaymentHistory rows={d?.rows} />
    </div>
  );
}

/* ---------- Read-only record view ---------- */
function ViewRecord({ entity, row, onClose, onEdit }) {
  const sec = SECTIONS[entity];
  const { staff } = useAdmin();
  const who = id => staff.find(s => +s.id === +id)?.name || row.assigned_name || row.handler_name || '—';
  const show = ([k, label, type]) => {
    let v = row[k];
    if (type === 'image') return v ? <div key={k} className="vr-item full"><dt>{label}</dt><dd><img className="vr-img" src={asset(v)} alt="" /></dd></div> : null;
    if (type === 'video') return null;
    if (type === 'switch') v = +v ? 'Yes' : 'No';
    else if (type === 'staff') v = v ? who(v) : 'Unassigned';
    else if (k === 'role') v = ROLE_LABEL[v] || v;
    else if (k === 'price') v = v ? money(v, row.type) : '';
    else if (k === 'features' && typeof v === 'string' && v.startsWith('[')) { try { v = JSON.parse(v).join(', '); } catch (e) { /* keep */ } }
    else if (type === 'select' && v) v = String(v).replace(/_/g, ' ');
    if (v === null || v === undefined || v === '') v = '—';
    let out = v;
    if (k === 'phone' && row.phone) out = <a href={`tel:${row.phone}`}>{row.phone}</a>;
    if (k === 'email' && row.email) out = <a href={`mailto:${row.email}`}>{row.email}</a>;
    if (k === 'status' && STATUS_IC[row.status]) out = <span className={`st-label st-${row.status}`}><Ic n={STATUS_IC[row.status]} />{STATUS_TIP[row.status]}</span>;
    return <div key={k} className={`vr-item${type === 'textarea' ? ' full' : ''}`}><dt>{label}</dt><dd>{out}</dd></div>;
  };
  const od = entity === 'leads' && row.lead_type === 'owner' ? ownerDetails(row) : null;
  return (
    <Modal open onClose={onClose} title={row[sec.title] || `View ${sec.one}`} size={entity === 'properties' ? 'lg' : ''}>
      {od && <div className="note info owner-note"><Ic n="home" /><div><b>Owner lead: {od.service}</b><div>{ownerSummary(row)}</div></div></div>}
      {entity === 'properties' && row.posted_by === 'member' && <OwnerContact row={row} />}
      {(entity === 'leads' || entity === 'tours') && row.owner_name && <div className="note owner-note"><Ic n="user" /><div>{ownerLine(row)}</div></div>}
      <dl className="vr-grid">
        {sec.fields.map(show)}
        {entity === 'tours' && row.payment_status && row.payment_status !== 'not_required' && <div className="vr-item"><dt>Booking fee</dt><dd><PayBadge r={row} />{row.payment_ref && <div className="s"><code>{row.payment_ref}</code></div>}</dd></div>}
        {row.created_at && <div className="vr-item"><dt>Received</dt><dd title={row.created_at}>{ago(row.created_at)} · <span className="s">{row.created_at}</span></dd></div>}
      </dl>
      {entity === 'tours' && row.payment_status && row.payment_status !== 'not_required' && <TourPayments id={row.id} status={row.payment_status} />}
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
        {onEdit && <button type="button" className="btn btn-primary" onClick={onEdit}><Ic n="edit" />Edit</button>}
      </div>
    </Modal>
  );
}

/* ---------- List view ---------- */
export default function Crud({ entity, q }) {
  const sec = SECTIONS[entity];
  const { user, staff } = useAdmin();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [view, setView] = useState(null);
  const [move, setMove] = useState(null);
  const [handlers, setHandlers] = useState(false);
  const [payFor, setPayFor] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [hl, setHl] = useState({});
  const timer = useRef(null);

  const load = () => get(`admin/e/${entity}`).then(r => setRows(r.rows)).catch(e => { toast(e.message, 'err'); setRows([]); });
  useEffect(() => { setRows(null); setFilter('all'); setSearch(''); load(); }, [entity]); // eslint-disable-line react-hooks/exhaustive-deps
  const flash = id => { setHl(h => ({ ...h, [id]: Date.now() })); setTimeout(() => setHl(h => { const c = { ...h }; delete c[id]; return c; }), 2300); };

  // Live: insert/update/delete rows in place with a short highlight
  useLive(entity, d => {
    if (d.action === 'deleted') return setRows(rs => rs && rs.filter(r => String(r.id) !== String(d.id)));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => load().then(() => flash(d.id)), 250);
  }, [entity]);

  const saveField = async (r, k, v) => {
    const prev = rows;
    setRows(rs => rs.map(x => x.id === r.id ? { ...x, [k]: v } : x));
    try { await post(`admin/e/${entity}`, { data: { id: r.id, [k]: v } }); toast(k === 'status' ? `Marked as ${String(v).replace('_', ' ')}` : 'Saved'); flash(r.id); }
    catch (e) { setRows(prev); toast(e.message, 'err'); }
  };
  const remove = async r => {
    if (!(await confirmDialog({ title: `Delete this ${sec.one || 'record'}?`, message: `"${r[sec.title] || 'This record'}" will be deleted. This cannot be undone.`, confirmLabel: 'Delete', danger: true }))) return;
    try { await del(`admin/e/${entity}/${r.id}`); toast('Deleted'); setRows(rs => rs.filter(x => x.id !== r.id)); } catch (e) { toast(e.message, 'err'); }
  };

  const filters = FILTERS[entity];
  const list = useMemo(() => {
    if (!rows) return [];
    let l = rows;
    if (filters) l = l.filter((filters.find(f => f[0] === filter) || filters[0])[2]);
    const s = [q, search].filter(Boolean).join(' ');
    if (s) l = l.filter(r => matchRow(r, s));
    return l;
  }, [rows, filter, q, search, filters]);

  const pickStatus = async (r, s) => {
    if (ASK[s] && !(await confirmDialog({ title: ASK[s], message: `"${r[sec.title] || 'This record'}" will be marked as ${STATUS_TIP[s].toLowerCase()}.`, confirmLabel: STATUS_TIP[s], danger: true }))) return;
    saveField(r, 'status', s);
  };

  const cell = (r, c) => {
    if (c === 'status') {
      const opts = entity === 'tours' ? TOUR_STATUS : LEAD_STATUS;
      const mine = user.role !== 'agent' || +r.assigned_to === user.id || (entity === 'leads' && !r.assigned_to);
      return <StatusIcons row={r} opts={opts} disabled={!mine} onPick={s => pickStatus(r, s)} />;
    }
    if (c === 'review') {
      if (r.posted_by !== 'member' || r.review_status === 'approved') return tag(r.review_status);
      return <div className="pay-cell">{tag(r.review_status)}{can(user, 'review') && <button className="btn btn-ok btn-sm" onClick={() => saveField(r, 'review_status', 'approved')}><Ic n="check" />Approve</button>}</div>;
    }
    if (c === 'pay') {
      if (!r.payment_status || r.payment_status === 'not_required') return <PayBadge r={r} />;
      const mine = user.role !== 'agent' || +r.assigned_to === user.id;
      return <div className="pay-cell"><div><PayBadge r={r} /></div>
        {mine && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPayFor(r)} title="Payment history, or record cash / MoMo / waived / refunded"><Ic n="wallet" />Payment</button>}
      </div>;
    }
    if (c === 'assign') {
      if (user.role === 'agent') {
        if (+r.assigned_to === user.id) return <span className="tag ok">You</span>;
        return r.assigned_to ? <span className="s">{r.assigned_name}</span> : <button className="btn btn-ghost btn-sm" onClick={() => saveField(r, 'assigned_to', user.id)}>Assign to me</button>;
      }
      return <select className="inline" value={r.assigned_to || ''} aria-label="Assign to" onChange={e => saveField(r, 'assigned_to', e.target.value || null)}>
        <option value="">Unassigned</option>{staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>;
    }
    if (c === 'active') return <Switch checked={+r.active} onChange={v => saveField(r, 'active', v ? 1 : 0)} aria-label={`${r[sec.title]} visible`} />;
    return c(r);
  };
  const cols = COLUMNS[entity];
  const canAdd = !(user.role === 'agent' && entity === 'leads') && entity !== 'members';
  const canDelete = user.role !== 'agent';

  return (
    <div className="card panel">
      <div className="panel-head">
        <div><h2>{sec.label}</h2><p>{rows ? `${list.length} of ${rows.length} record${rows.length === 1 ? '' : 's'}` : 'Loading…'}</p></div>
        <div className="tools">
          <TableSearch value={search} onChange={setSearch} placeholder={`Search ${sec.label.toLowerCase()}…`} />
          <button className="btn btn-outline btn-sm" onClick={load} aria-label="Refresh" title="Refresh"><Ic n="refresh" /></button>
          {entity === 'properties' && user.role !== 'agent' && <button className="btn btn-outline" onClick={() => setHandlers(true)}><Ic n="users" />Assign handlers</button>}
          {entity === 'tours' && <FeeButton />}
          {entity === 'tours' && <button className="btn btn-outline btn-sm" onClick={() => setExporting(true)} title="Export tour payments (CSV)"><Ic n="download" />Payments CSV</button>}
          {canAdd && <button className="btn btn-primary" onClick={() => setForm({})}><Ic n="plus" />Add {sec.one}</button>}
        </div>
      </div>
      {filters && rows && (
        <div className="tabs" role="tablist">
          {filters.map(([k, l, f]) => <button key={k} className="tab" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}>{l}<span className="n">{rows.filter(f).length}</span></button>)}
        </div>
      )}
      {!rows ? <Loading bare /> : !list.length ? <Empty icon={search || q ? 'search' : sec.icon === 'calendar' ? 'calendar' : 'home'}>
        {search || q ? <>Nothing matches “{search || q}”. <button className="btn btn-ghost btn-sm" onClick={() => setSearch('')}>Clear search</button></> : 'Nothing here yet.'}</Empty> : (
        <div className="table-wrap">
          <table className="stack">
            <thead><tr>{cols.map(([h], i) => <th key={i}>{h}</th>)}<th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {list.map(r => (
                <tr key={r.id} className={hl[r.id] ? 'flash' : ''}>
                  {cols.map(([h, c], i) => <td key={i} data-label={h}>{cell(r, c)}</td>)}
                  <td className="actions-cell"><div className="actions">
                    {entity === 'properties' && r.review_status === 'approved' && r.status !== 'hidden' && <a className="icon-btn" href={`${document.querySelector('meta[name=lh-base]').content}/property/${r.id}`} target="_blank" rel="noopener" aria-label="View on website"><Ic n="ext" /></a>}
                    {entity === 'tours' && r.status !== 'completed' && (user.role !== 'agent' || +r.assigned_to === user.id) &&
                      <button className="icon-btn" onClick={() => setMove(r)} aria-label={`Reschedule tour of ${r.name}`} title="Reschedule"><Ic n="calendar" /></button>}
                    <button className="icon-btn" onClick={() => setView(r)} aria-label={`View ${r[sec.title] || ''}`} title="View"><Ic n="eye" /></button>
                    <button className="icon-btn" onClick={() => setForm(r)} aria-label={`Edit ${r[sec.title] || ''}`} title="Edit"><Ic n="edit" /></button>
                    {canDelete && <button className="icon-btn del" onClick={() => remove(r)} aria-label={`Delete ${r[sec.title] || ''}`} title="Delete"><Ic n="trash" /></button>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {form && <RecordForm key={form.id || 'new'} entity={entity} row={form} onClose={() => setForm(null)}
        onSaved={(row, created, keepOpen) => { load(); if (row) flash(row.id); if (keepOpen && row) setForm(row); }} />}
      {view && <ViewRecord entity={entity} row={rows?.find(x => x.id === view.id) || view} onClose={() => setView(null)} onEdit={() => { setForm(rows?.find(x => x.id === view.id) || view); setView(null); }} />}
      {payFor && <PaymentDialog tour={rows?.find(x => x.id === payFor.id) || payFor} onClose={() => setPayFor(null)} onSaved={row => { load(); if (row) flash(row.id); }} />}
      {exporting && <ExportPayments onClose={() => setExporting(false)} />}
      {handlers && <HandlersModal onClose={() => setHandlers(false)} onSaved={load} />}
      {move && <Reschedule tour={move} onClose={() => setMove(null)} onDone={row => { load(); flash(row.id); }} />}
    </div>
  );
}
