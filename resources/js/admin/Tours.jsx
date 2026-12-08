/* Tour Bookings (Phase 2): list view (generic) + week calendar view. Agents see only tours assigned to them. */
import { useEffect, useMemo, useState } from 'react';
import { get, post } from '../shared/api';
import { Modal, useToast } from '../shared/ui';
import Crud, { payLabel } from './Crud';
import { Ic } from './ui';
import Reschedule from './Reschedule';
import { PaymentDialog } from './TourFee';
import { TOUR_STATUS } from './sections';
import { useAdmin, useLive } from './context';

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monday = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

function Week() {
  const { user, staff, settings } = useAdmin();
  const toast = useToast();
  const [start, setStart] = useState(() => monday(new Date()));
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(null);
  const [move, setMove] = useState(null);
  const [payFor, setPayFor] = useState(null);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; }), [start]);
  const blocked = String(settings?.tour_blocked_days ?? '0').split(',').filter(Boolean).map(Number);
  const load = () => get(`admin/e/tours?from=${ymd(days[0])}&to=${ymd(days[6])}`).then(r => setRows(r.rows));
  useEffect(() => { setRows(null); load(); }, [start]); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('tours', () => load(), [start]);
  const shift = n => setStart(s => { const d = new Date(s); d.setDate(d.getDate() + n * 7); return d; });
  const today = ymd(new Date());
  const update = async (r, k, v) => {
    try { await post('admin/e/tours', { data: { id: r.id, [k]: v } }); toast('Saved'); load(); setOpen(o => o && { ...o, [k]: v }); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <div className="card panel">
      <div className="panel-head">
        <div><h2>Week of {days[0].toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – {days[6].toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</h2>
          <p>{rows ? `${rows.length} tour${rows.length === 1 ? '' : 's'} this week` : 'Loading…'}{user.role === 'agent' ? ' · showing tours assigned to you' : ''}</p></div>
        <div className="tools">
          <button className="btn btn-outline btn-sm" onClick={() => shift(-1)} aria-label="Previous week"><Ic n="left" /></button>
          <button className="btn btn-ghost btn-sm" onClick={() => setStart(monday(new Date()))}>This week</button>
          <button className="btn btn-outline btn-sm" onClick={() => shift(1)} aria-label="Next week"><Ic n="right" /></button>
        </div>
      </div>
      <div className="cal">
        {days.map(d => {
          const k = ymd(d), list = (rows || []).filter(r => r.tour_date === k).sort((a, b) => a.time_slot.localeCompare(b.time_slot));
          return (
            <div key={k} className={`cal-day${k === today ? ' today' : ''}${blocked.includes(d.getDay()) ? ' blocked' : ''}`}>
              <h4><span>{d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</span>{list.length > 0 && <span className="tag">{list.length}</span>}</h4>
              <div className="evs">
                {list.map(r => (
                  <button key={r.id} className={`cal-ev ${r.status}`} onClick={() => setOpen(r)}>
                    <b>{r.time_slot} · {r.name}{r.payment_status === 'paid' && <span className="paid-dot" title="Booking fee paid"> ✓ paid</span>}</b>{r.property_title}<br /><span className="muted">{r.tour_type === 'video' ? 'Video' : 'In person'}{r.assigned_name ? ` · ${r.assigned_name}` : ''}</span>
                  </button>
                ))}
                {blocked.includes(d.getDay()) && !list.length && <span className="muted small" style={{ padding: 4 }}>No tours (blocked day)</span>}
              </div>
            </div>
          );
        })}
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `Tour #${open.id}: ${open.name}` : ''} labelledBy="tour-detail"
        actions={<button className="btn btn-ghost" onClick={() => setOpen(null)}>Close</button>}>
        {open && (
          <div className="form-grid">
            <div className="fld"><span>When</span><b>{open.tour_date} at {open.time_slot}</b> ({open.tour_type === 'video' ? 'video call' : 'in person'})</div>
            <div className="fld"><span>Contact</span><a href={`tel:${open.phone}`}>{open.phone}</a>{open.email && <div><a href={`mailto:${open.email}`}>{open.email}</a></div>}</div>
            <div className="fld full"><span>Property</span>{open.property_title}
              {open.owner_name && <div className="s owner-line">Owner: {open.owner_name}{open.owner_phone ? <> · <a href={`tel:${open.owner_phone}`}>{open.owner_phone}</a></> : ''} (Leonards Homes arranges access with the owner)</div>}</div>
            <div className="fld full"><span>Booking fee</span>{payLabel(open)}
              {open.payment_status && open.payment_status !== 'not_required' && (user.role !== 'agent' || +open.assigned_to === user.id) && (
                <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 8 }} onClick={() => { setPayFor(open); setOpen(null); }}><Ic n="wallet" />Payment history / record payment</button>)}
            </div>
            {open.note && <div className="fld full"><span>Note</span>{open.note}</div>}
            <div className="fld"><span>Status</span><select value={open.status} onChange={e => update(open, 'status', e.target.value)}>{TOUR_STATUS.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</select></div>
            <div className="fld"><span>Agent</span>
              {user.role === 'agent' ? <b>{open.assigned_name || 'Unassigned'}</b> :
                <select value={open.assigned_to || ''} onChange={e => update(open, 'assigned_to', e.target.value || null)}><option value="">Unassigned</option>{staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
            </div>
            {open.prev_tour_date && <div className="fld full"><span>Rescheduled</span>From {open.prev_tour_date} at {open.prev_time_slot}{open.reschedule_reason ? `: ${open.reschedule_reason}` : ''}</div>}
            {open.status !== 'completed' && (user.role !== 'agent' || +open.assigned_to === user.id) &&
              <button type="button" className="btn btn-outline full" onClick={() => { setMove(open); setOpen(null); }}><Ic n="calendar" />Reschedule</button>}
            <a className="btn btn-ok full" href={`https://wa.me/${String(open.phone).replace(/\D/g, '').replace(/^0/, '233')}?text=${encodeURIComponent(`Hello ${open.name}, this is Leonards Homes confirming your tour of "${open.property_title}" on ${open.tour_date} at ${open.time_slot}.`)}`} target="_blank" rel="noopener">Message on WhatsApp</a>
          </div>
        )}
      </Modal>
      {move && <Reschedule tour={move} onClose={() => setMove(null)} onDone={() => load()} />}
      {payFor && <PaymentDialog tour={payFor} onClose={() => setPayFor(null)} onSaved={() => load()} />}
    </div>
  );
}

export default function Tours() {
  const [view, setView] = useState(() => localStorage.getItem('lh_tour_view') || 'list');
  useEffect(() => { try { localStorage.setItem('lh_tour_view', view); } catch (e) { /* ignore */ } }, [view]);
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <div className="seg" role="group" aria-label="View">
          <button aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
          <button aria-pressed={view === 'week'} onClick={() => setView('week')}>Week calendar</button>
        </div>
      </div>
      {view === 'list' ? <Crud entity="tours" /> : <Week />}
    </>
  );
}
