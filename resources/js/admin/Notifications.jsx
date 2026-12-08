/* Admin › Notifications: write, schedule and send in-app notifications to members; delivery + read stats; full log. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ago, del, get, post } from '../shared/api';
import { Empty, Fld, Modal, confirmDialog, useToast } from '../shared/ui';
import { Ic, Kpi, TableSearch } from './ui';
import { useLive } from './context';
import RichText from './RichText';
import Loading from './Loading';

export const KIND_LABEL = { announcement: 'Announcement', promotion: 'Promotion', update: 'Property update', system: 'System',
  listing: 'Listing', interest: 'Interest', tour: 'Tour', payment: 'Payment' };
const AUDIENCE = [
  ['all', 'All members', 'Everyone with an active account', 'users'],
  ['owners', 'Property owners', 'Owners, agents, developers and anyone who listed a property', 'home'],
  ['buyers', 'Buyers & tenants', 'Buyer accounts and anyone who booked a tour', 'search'],
  ['types', 'Member types', 'Choose one or more account types', 'grid'],
  ['selected', 'Selected members', 'Search and pick people', 'user'],
];
const TYPES = [['owner', 'Owners'], ['agent', 'Agents'], ['developer', 'Developers'], ['buyer', 'Buyers / tenants']];
const STATUS = { draft: ['Draft', ''], scheduled: ['Scheduled', 'warn'], sending: ['Sending…', 'viewing'], sent: ['Sent', 'ok'], cancelled: ['Cancelled', 'bad'] };
const pad = n => String(n).padStart(2, '0');
const localInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fmt = s => s ? new Date(String(s).replace(' ', 'T')).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const plain = html => { const d = document.createElement('div'); d.innerHTML = html || ''; return (d.textContent || '').trim(); };
const audienceText = c => c.audience === 'types' ? (c.audience_types || []).map(t => TYPES.find(x => x[0] === t)?.[1] || t).join(', ')
  : c.audience === 'selected' ? `${(c.member_ids || []).length} selected member${(c.member_ids || []).length === 1 ? '' : 's'}` : AUDIENCE.find(a => a[0] === c.audience)?.[1];

/* ---------- Member picker ---------- */
function MemberPicker({ value, onChange }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState([]);
  const t = useRef(null);
  useEffect(() => {
    clearTimeout(t.current);
    t.current = setTimeout(() => get('admin/notifications/members?q=' + encodeURIComponent(q)).then(r => setRes(r.rows)).catch(() => {}), 220);
    return () => clearTimeout(t.current);
  }, [q]);
  const ids = value.map(m => m.id);
  return (
    <div className="mpick">
      {value.length > 0 && <div className="chips">{value.map(m => <span key={m.id} className="chip">{m.name}<button type="button" aria-label={`Remove ${m.name}`} onClick={() => onChange(value.filter(x => x.id !== m.id))}><Ic n="x" /></button></span>)}</div>}
      <label className="search full-w"><Ic n="search" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search members by name, email or phone…" aria-label="Search members" /></label>
      <div className="mpick-list" role="listbox" aria-label="Members">
        {res.map(m => (
          <button type="button" key={m.id} role="option" aria-selected={ids.includes(m.id)} onClick={() => onChange(ids.includes(m.id) ? value.filter(x => x.id !== m.id) : [...value, m])}>
            <span className="av">{(m.name || '?')[0].toUpperCase()}</span><span><b>{m.name}</b><small>{m.email} · {m.type}</small></span>{ids.includes(m.id) && <Ic n="check" />}
          </button>
        ))}
        {!res.length && <p className="muted small" style={{ padding: 10 }}>No members found.</p>}
      </div>
    </div>
  );
}

/* ---------- Composer ---------- */
function Composer({ row, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(() => ({
    id: row.id, title: row.title || '', body: row.body || '', url: row.url || '', kind: row.kind || 'announcement',
    audience: row.audience || 'all', audience_types: row.audience_types || [], members: row.selected || [],
    mode: row.status === 'scheduled' ? 'schedule' : 'now',
    send_at: row.send_at ? row.send_at.replace(' ', 'T').slice(0, 16) : localInput(new Date(Date.now() + 3600e3)),
  }));
  const [reach, setReach] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const payload = mode => ({ id: f.id, title: f.title, body: f.body, url: f.url, kind: f.kind, audience: f.audience,
    audience_types: f.audience_types, member_ids: f.members.map(m => m.id), mode, send_at: f.send_at });

  useEffect(() => {
    if ((f.audience === 'types' && !f.audience_types.length) || (f.audience === 'selected' && !f.members.length)) return setReach(0);
    const t = setTimeout(() => post('admin/notifications/preview', { audience: f.audience, audience_types: f.audience_types, member_ids: f.members.map(m => m.id) })
      .then(r => setReach(r.count)).catch(() => setReach(null)), 250);
    return () => clearTimeout(t);
  }, [f.audience, f.audience_types, f.members]);

  const save = async mode => {
    if (mode === 'now' && !(await confirmDialog({ title: 'Send this notification now?', message: `"${f.title}" goes to ${reach} member${reach === 1 ? '' : 's'} straight away. It cannot be unsent.`, confirmLabel: `Send to ${reach}`, tone: 'info', icon: 'send' }))) return;
    setBusy(true);
    try {
      const r = await post('admin/notifications', payload(mode));
      toast(mode === 'now' ? `Sent to ${r.sent} member${r.sent === 1 ? '' : 's'}` : mode === 'schedule' ? `Scheduled for ${fmt(f.send_at.replace('T', ' '))}` : 'Draft saved');
      onSaved(); onClose();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const primary = f.mode === 'schedule' ? ['schedule', 'Schedule', 'clock'] : ['now', 'Send now', 'send'];

  return (
    <Modal open onClose={onClose} title={f.id ? 'Edit notification' : 'New notification'} size="lg"
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-outline" disabled={busy || !f.title.trim()} onClick={() => save('draft')}>Save draft</button>
        <button className="btn btn-primary" disabled={busy || !f.title.trim() || !reach} onClick={() => save(primary[0])}><Ic n={primary[2]} />{busy ? 'Please wait…' : primary[1]}</button>
      </>}>
      <div className="composer">
        <div className="composer-form">
          <div className="form-grid">
            <Fld label="Type"><select value={f.kind} onChange={e => set('kind', e.target.value)}>{['announcement', 'promotion', 'update', 'system'].map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></Fld>
            <Fld label="Link (optional)" hint="e.g. /properties, /p/list-your-property or https://…"><input value={f.url} onChange={e => set('url', e.target.value)} placeholder="/properties" /></Fld>
            <Fld label="Title" full><input value={f.title} onChange={e => set('title', e.target.value)} maxLength={200} placeholder="e.g. New 3-bedroom homes in East Legon" required /></Fld>
            <div className="fld full"><span className="fl">Message</span><RichText value={f.body} onChange={v => set('body', v)} label="Message" minHeight={150} /></div>
          </div>

          <h3 className="sub-h">Who receives it</h3>
          <div className="aud-grid" role="radiogroup" aria-label="Audience">
            {AUDIENCE.map(([k, l, d, ic]) => (
              <button type="button" key={k} role="radio" aria-checked={f.audience === k} className="aud" onClick={() => set('audience', k)}>
                <Ic n={ic} /><span><b>{l}</b><small>{d}</small></span>
              </button>
            ))}
          </div>
          {f.audience === 'types' && <div className="seg" style={{ marginTop: 10 }} role="group" aria-label="Member types">
            {TYPES.map(([k, l]) => <button type="button" key={k} aria-pressed={f.audience_types.includes(k)} onClick={() => set('audience_types', f.audience_types.includes(k) ? f.audience_types.filter(x => x !== k) : [...f.audience_types, k])}>{l}</button>)}
          </div>}
          {f.audience === 'selected' && <div style={{ marginTop: 10 }}><MemberPicker value={f.members} onChange={v => set('members', v)} /></div>}
          <p className={`reach${reach === 0 ? ' none' : ''}`}><Ic n="users" />{reach === null ? 'Counting…' : reach === 0 ? 'No active members match yet' : <>Reaches <b>{reach.toLocaleString()}</b> member{reach === 1 ? '' : 's'}</>}</p>

          <h3 className="sub-h">When</h3>
          <div className="seg" role="group" aria-label="When to send">
            <button type="button" aria-pressed={f.mode === 'now'} onClick={() => set('mode', 'now')}>Send now</button>
            <button type="button" aria-pressed={f.mode === 'schedule'} onClick={() => set('mode', 'schedule')}>Schedule</button>
          </div>
          {f.mode === 'schedule' && <Fld label="Send on"><input type="datetime-local" value={f.send_at} min={localInput(new Date())} onChange={e => set('send_at', e.target.value)} /></Fld>}
        </div>

        <aside className="composer-preview" aria-label="Preview">
          <span className="muted small">How members see it</span>
          <div className="np-card">
            <span className={`np-kind k-${f.kind}`}>{KIND_LABEL[f.kind]}</span>
            <b>{f.title || 'Your title'}</b>
            <div className="np-body" dangerouslySetInnerHTML={{ __html: f.body || '<p class="muted">Your message…</p>' }} />
            {f.url && <span className="np-link">Open <Ic n="right" /></span>}
            <small className="muted">just now</small>
          </div>
          <p className="muted small">Shown under the bell in the member dashboard, with a live pop-up for members who are online. The message is cleaned for safety when saved.</p>
        </aside>
      </div>
    </Modal>
  );
}

/* ---------- Delivery log ---------- */
function Log({ q }) {
  const [rows, setRows] = useState(null);
  const [kind, setKind] = useState('');
  const [state, setState] = useState('');
  const load = () => get(`admin/notifications/log?kind=${kind}&state=${state}&q=${encodeURIComponent(q || '')}`).then(r => setRows(r.rows)).catch(() => setRows([]));
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [kind, state, q]); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('notifications', () => load(), [kind, state, q]);
  return (
    <>
      <div className="filter-row">
        <select value={kind} onChange={e => setKind(e.target.value)} aria-label="Type"><option value="">All types</option>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select value={state} onChange={e => setState(e.target.value)} aria-label="Read status"><option value="">Read and unread</option><option value="unread">Unread</option><option value="read">Read</option></select>
        <span className="muted small">Latest 300 · automatic alerts and sent messages</span>
      </div>
      {!rows ? <Loading rows={6} /> : !rows.length ? <Empty icon="bell">No notifications match.</Empty> : (
        <div className="table-wrap"><table className="stack">
          <thead><tr><th>When</th><th>Member</th><th>Type</th><th>Notification</th><th>Status</th></tr></thead>
          <tbody>{rows.map(n => (
            <tr key={n.id}>
              <td data-label="When" className="s" title={n.created_at}>{ago(n.created_at)}</td>
              <td data-label="Member"><div className="t">{n.member_name}</div><div className="s">{n.member_type}</div></td>
              <td data-label="Type"><span className={`np-kind k-${n.kind}`}>{KIND_LABEL[n.kind] || n.kind}</span>{n.campaign_id ? '' : <div className="s">automatic</div>}</td>
              <td data-label="Notification">{n.title}</td>
              <td data-label="Status">{n.read_at ? <span className="tag ok" title={n.read_at}>Read</span> : <span className="tag">Unread</span>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}

/* ---------- Main ---------- */
export default function Notifications() {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('messages');
  const [filter, setFilter] = useState('all');
  const [edit, setEdit] = useState(null);
  const load = () => get('admin/notifications').then(setD).catch(e => toast(e.message, 'err'));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('notifications', () => load());

  const list = useMemo(() => {
    if (!d) return [];
    const s = (q || '').toLowerCase();
    return d.rows.filter(c => (filter === 'all' || c.status === filter) && (!s || `${c.title} ${plain(c.body)}`.toLowerCase().includes(s)));
  }, [d, filter, q]);

  const act = async (c, what) => {
    try {
      if (what === 'send') { if (!(await confirmDialog({ title: 'Send now?', message: `"${c.title}" goes to its audience straight away. It cannot be unsent.`, confirmLabel: 'Send now', tone: 'info', icon: 'send' }))) return; const r = await post(`admin/notifications/${c.id}/send`); toast(`Sent to ${r.sent} members`); }
      if (what === 'cancel') { await post(`admin/notifications/${c.id}/cancel`); toast('Schedule cancelled'); }
      if (what === 'delete') {
        if (!(await confirmDialog({ title: 'Delete this notification?', message: c.status === 'sent' ? `"${c.title}" is also removed from members' notification lists.` : `"${c.title}" will be deleted.`, confirmLabel: 'Delete', danger: true }))) return;
        await del(`admin/notifications/${c.id}`); toast('Deleted');
      }
      load();
    } catch (e) { toast(e.message, 'err'); }
  };
  const duplicate = c => setEdit({ ...c, id: undefined, status: 'draft', title: c.title + ' (copy)', send_at: null });

  if (!d) return <Loading kpis rows={5} />;
  const t = d.totals;
  const counts = d.rows.reduce((a, c) => ({ ...a, [c.status]: (a[c.status] || 0) + 1 }), {});
  return (
    <>
      <div className="kpis">
        <Kpi icon="users" value={t.members} label="Members who can receive" />
        <Kpi icon="send" value={t.sent_30} label="Messages delivered (30 days)" />
        <Kpi icon="eye" value={t.sent_30 ? Math.round(t.read_30 / t.sent_30 * 100) : 0} fmt={v => `${v}%`} label="Read rate (30 days)" />
        <Kpi icon="bell" value={t.auto_30} label="Automatic alerts (30 days)" />
      </div>
      <div className="card panel">
        <div className="panel-head">
          <div><h2>Notification Center</h2><p>Send announcements, offers and updates to owners, buyers or selected members</p></div>
          <div className="tools"><TableSearch value={q} onChange={setQ} placeholder={tab === 'log' ? 'Search the delivery log…' : 'Search notifications…'} /><button className="btn btn-primary" onClick={() => setEdit({})}><Ic n="plus" />New notification</button></div>
        </div>
        <div className="tabs" role="tablist">
          <button className="tab" role="tab" aria-selected={tab === 'messages'} onClick={() => setTab('messages')}>Messages<span className="n">{d.rows.length}</span></button>
          <button className="tab" role="tab" aria-selected={tab === 'log'} onClick={() => setTab('log')}>Delivery log</button>
        </div>
        {tab === 'log' ? <Log q={q} /> : (
          <>
            <div className="filter-row">
              <div className="seg" role="group" aria-label="Status">{[['all', 'All'], ['scheduled', 'Scheduled'], ['draft', 'Drafts'], ['sent', 'Sent'], ['cancelled', 'Cancelled']].map(([k, l]) =>
                <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}{k !== 'all' && counts[k] ? ` (${counts[k]})` : ''}</button>)}</div>
            </div>
            {!list.length ? <Empty icon="bell">{d.rows.length ? 'Nothing matches.' : <>No notifications yet. <button className="btn btn-ghost btn-sm" onClick={() => setEdit({})}>Write the first one</button></>}</Empty> : (
              <div className="table-wrap"><table className="stack">
                <thead><tr><th>Notification</th><th>Audience</th><th>Status</th><th>Delivery</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{list.map(c => {
                  const [sl, sc] = STATUS[c.status] || [c.status, ''];
                  const rate = c.recipients ? Math.round(c.reads / c.recipients * 100) : 0;
                  return (
                    <tr key={c.id}>
                      <td data-label="Notification"><span className={`np-kind k-${c.kind}`}>{KIND_LABEL[c.kind]}</span><div className="t">{c.title}</div><div className="s clamp">{plain(c.body)}</div></td>
                      <td data-label="Audience">{audienceText(c)}</td>
                      <td data-label="Status"><span className={`tag ${sc}`}>{sl}</span>
                        <div className="s">{c.status === 'scheduled' ? fmt(c.send_at) : c.status === 'sent' ? fmt(c.sent_at) : c.created_by_name ? `by ${c.created_by_name}` : ''}</div></td>
                      <td data-label="Delivery">{c.status === 'sent' ? <div className="deliv"><span><b>{c.recipients}</b> delivered · <b>{c.reads}</b> read</span><div className="track"><i style={{ width: rate + '%' }} /></div><small>{rate}% read</small></div> : <span className="s">—</span>}</td>
                      <td className="actions-cell"><div className="actions">
                        {['draft', 'scheduled'].includes(c.status) && <button className="icon-btn" title="Send now" aria-label={`Send ${c.title} now`} onClick={() => act(c, 'send')}><Ic n="send" /></button>}
                        {['draft', 'scheduled'].includes(c.status) && <button className="icon-btn" title="Edit" aria-label={`Edit ${c.title}`} onClick={() => setEdit(c)}><Ic n="edit" /></button>}
                        {c.status === 'scheduled' && <button className="icon-btn" title="Cancel schedule" aria-label={`Cancel ${c.title}`} onClick={() => act(c, 'cancel')}><Ic n="x" /></button>}
                        <button className="icon-btn" title="Duplicate" aria-label={`Duplicate ${c.title}`} onClick={() => duplicate(c)}><Ic n="copy" /></button>
                        <button className="icon-btn del" title="Delete" aria-label={`Delete ${c.title}`} onClick={() => act(c, 'delete')}><Ic n="trash" /></button>
                      </div></td>
                    </tr>
                  );
                })}</tbody>
              </table></div>
            )}
          </>
        )}
      </div>
      {edit && <Composer row={edit} onClose={() => setEdit(null)} onSaved={load} />}
    </>
  );
}
