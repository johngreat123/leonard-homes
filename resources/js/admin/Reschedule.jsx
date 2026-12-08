/* Reschedule a tour: new date + time, optional reason, then a ready WhatsApp message for the customer. */
import { useState } from 'react';
import { post } from '../shared/api';
import { Fld, Modal, Switch, useToast } from '../shared/ui';
import { Ic } from './ui';
import { useAdmin } from './context';

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nice = (date, slot) => {
  const [y, m, d] = String(date).split('-').map(Number);
  return `${new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} at ${slot}`;
};

export default function Reschedule({ tour, onClose, onDone }) {
  const { settings } = useAdmin();
  const toast = useToast();
  const slots = String(settings?.tour_slots || '09:00,10:00,11:00,12:00,13:00,14:00,15:00,16:00').split(',').map(s => s.trim()).filter(Boolean);
  const blocked = String(settings?.tour_blocked_days ?? '0').split(',').filter(Boolean).map(Number);
  const [date, setDate] = useState(tour.tour_date >= ymd(new Date()) ? tour.tour_date : ymd(new Date()));
  const [slot, setSlot] = useState(tour.time_slot);
  const [reason, setReason] = useState('');
  const [confirmIt, setConfirmIt] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  const day = (() => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).getDay(); })();
  const same = date === tour.tour_date && slot === tour.time_slot;

  const save = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await post(`admin/tours/${tour.id}/reschedule`, { tour_date: date, time_slot: slot, reason, confirm: confirmIt ? 1 : 0 });
      toast(`Tour moved to ${r.when}`);
      setDone(r);
      onDone?.(r.row);
    } catch (ex) { toast(ex.message, 'err'); }
    setBusy(false);
  };

  if (done) return (
    <Modal open onClose={onClose} title="Tour rescheduled" size="sm"
      actions={<><button className="btn btn-ghost" onClick={onClose}>Close</button>
        <a className="btn btn-ok" href={done.whatsapp} target="_blank" rel="noopener" onClick={onClose}>Tell {tour.name.split(' ')[0]} on WhatsApp</a></>}>
      <div className="resched-was"><Ic n="calendar" /><div><s>{nice(tour.tour_date, tour.time_slot)}</s><br /><b>{done.when}</b></div></div>
      <p className="muted small">The team has been notified{tour.booked_by ? ' and the customer sees the new time in their account' : ''}. Send the customer a WhatsApp message so they know too.</p>
    </Modal>
  );

  return (
    <Modal open onClose={onClose} title={`Reschedule tour #T${tour.id}`} size="sm">
      <form onSubmit={save}>
        <div className="resched-was"><Ic n="clock" /><div><span className="muted small">{tour.name} · {tour.property_title}</span><br />Now: <b>{nice(tour.tour_date, tour.time_slot)}</b></div></div>
        <div className="form-grid">
          <Fld label="New date" full>
            <input type="date" value={date} min={ymd(new Date())} onChange={e => setDate(e.target.value)} required />
            {blocked.includes(day) && <small style={{ color: 'var(--warn)' }}>Tours are normally closed on this day.</small>}
          </Fld>
          <Fld label="New time" full>
            <div className="slot-pick" role="group" aria-label="Time slots">
              {slots.map(s => <button type="button" key={s} aria-pressed={slot === s} onClick={() => setSlot(s)}>{s}</button>)}
            </div>
            <input type="time" value={slot} onChange={e => setSlot(e.target.value)} aria-label="Or type a time" style={{ marginTop: 8, maxWidth: 160 }} required />
          </Fld>
          <Fld label="Reason (optional, shown to the customer)" full>
            <input value={reason} onChange={e => setReason(e.target.value)} maxLength={255} placeholder="e.g. The owner is travelling that day" />
          </Fld>
          <div className="fld full"><Switch checked={confirmIt} onChange={setConfirmIt} label="Mark as confirmed (agreed with the customer)" /></div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || same}><Ic n="calendar" />{busy ? 'Saving…' : 'Reschedule'}</button>
        </div>
      </form>
    </Modal>
  );
}
