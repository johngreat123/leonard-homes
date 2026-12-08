/* Tour booking fee (Paystack): fee settings, Paystack keys panel, staff payment dialog + history, CSV export.
 * The server decides every amount; these screens only show and record. */
import { useEffect, useState } from 'react';
import { BASE, del, get, post } from '../shared/api';
import { Fld, Modal, Switch, confirmDialog, useToast } from '../shared/ui';
import { Ic } from './ui';
import { useAdmin } from './context';

export const PAY_LABEL = { not_required: 'No fee', unpaid: 'Unpaid', pending: 'Pending', paid: 'Paid', failed: 'Failed', refunded: 'Refunded', waived: 'Waived' };
const ghs = n => 'GH₵ ' + Number(n || 0).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Amount stored on the booking (pesewas), older rows: decimal. */
export const feeOf = r => r.fee_amount_pesewas != null ? r.fee_amount_pesewas / 100 : +r.fee_amount || 0;
const when = s => s ? new Date(String(s).replace(' ', 'T')).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

/** Coloured badge + amount (+ how it was paid). */
export function PayBadge({ r }) {
  if (!r.payment_status || r.payment_status === 'not_required') return <span className="s">No fee</span>;
  const opt = r.payment_option === 'pay_on_arrival' ? 'On arrival' : r.payment_option === 'pay_now' ? 'Pay now' : '';
  return <><span className={`tag pay-${r.payment_status}`}>{PAY_LABEL[r.payment_status] || r.payment_status}</span>
    <div className="s">{ghs(feeOf(r))}{opt ? ` · ${opt}` : ''}{r.payment_status === 'paid' && r.payment_method ? ` · ${r.payment_method}` : ''}</div></>;
}

/* ---------------- Payment history (every attempt) ---------------- */
export function PaymentHistory({ rows }) {
  if (!rows) return <p className="muted small">Loading payment history…</p>;
  if (!rows.length) return <p className="muted small">No payment attempts yet.</p>;
  return (
    <ol className="pay-hist">
      {rows.map(p => (
        <li key={p.id}>
          <span className={`tag pay-${p.status === 'duplicate' ? 'failed' : p.status === 'pending' ? 'pending' : p.status}`}>{p.status}</span>
          <div className="ph-main">
            <b>{p.amount}</b> · {p.channel_label}{p.detail ? ` (${p.detail})` : ''}
            <div className="s"><code>{p.reference}</code> · {when(p.paid_at || p.created_at)}{p.recorded_by_name ? ` · by ${p.recorded_by_name}` : ''}</div>
            {p.note && <div className="s ph-note">{p.note}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------------- Staff: record paid / waived / refunded (note required) ---------------- */
export function PaymentDialog({ tour, onClose, onSaved }) {
  const toast = useToast();
  const [hist, setHist] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { get(`admin/tours/${tour.id}/payments`).then(r => { setHist(r.rows); setReceipt(r.receipt_url); }).catch(e => { toast(e.message, 'err'); setHist([]); }); }, [tour.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = tour.payment_status;
  const opts = cur === 'paid' ? [['refunded', 'Refunded (money given back)']]
    : [['paid', 'Paid (cash / MoMo received)'], ['waived', 'Waived (no fee for this tour)'], ...(['failed', 'pending', 'waived'].includes(cur) ? [['unpaid', 'Back to unpaid']] : [])].filter(([k]) => k !== cur);
  const save = async e => {
    e.preventDefault();
    if (!status) return toast('Choose the new status', 'err');
    if (note.trim().length < 3) return toast('Please add a note', 'err');
    if (status === 'refunded' && !(await confirmDialog({ title: 'Mark as refunded?', message: 'This only records the refund. Send the money back in the Paystack dashboard (or by cash / MoMo) first.', confirmLabel: 'Mark refunded', danger: true }))) return;
    setBusy(true);
    try { const r = await post(`admin/tours/${tour.id}/payment`, { status, note: note.trim() }); setHist(r.rows); toast(`Booking fee marked as ${PAY_LABEL[status].toLowerCase()}`); onSaved?.(r.row); onClose(); }
    catch (ex) { toast(ex.message, 'err'); }
    setBusy(false);
  };
  return (
    <Modal open onClose={onClose} title={`Booking fee · Tour #T${tour.id}`} labelledBy="pay-dlg">
      <div className="pay-dlg-top"><PayBadge r={tour} />{receipt && <a className="btn btn-outline btn-sm" href={receipt} target="_blank" rel="noopener"><Ic n="file" />Receipt</a>}</div>
      <h3 className="pay-dlg-h">Payment history</h3>
      <PaymentHistory rows={hist} />
      {opts.length > 0 && (
        <form onSubmit={save} className="pay-dlg-form">
          <h3 className="pay-dlg-h">Record a change</h3>
          <div className="form-grid">
            <Fld label="New status"><select value={status} onChange={e => setStatus(e.target.value)} required><option value="">Choose…</option>{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Fld>
            <Fld label="Note (required)" full hint="Who received it, how, and why. Saved in the payment history and the Activity Log.">
              <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={400} required rows={3} placeholder="e.g. GH₵ 1.00 cash received by Ama at the property" /></Fld>
          </div>
          <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
        </form>
      )}
      {!opts.length && <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Close</button></div>}
    </Modal>
  );
}

/* ---------------- CSV export of tour payments ---------------- */
export function ExportPayments({ onClose }) {
  const t = new Date(), pad = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const [from, setFrom] = useState(ymd(new Date(t.getFullYear(), t.getMonth(), 1)));
  const [to, setTo] = useState(ymd(t));
  return (
    <Modal open onClose={onClose} title="Export tour payments (CSV)" labelledBy="exp-dlg"
      actions={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <a className="btn btn-primary" href={`${BASE}/api/admin/tours/payments/export?from=${from}&to=${to}`} download onClick={() => setTimeout(onClose, 300)}><Ic n="download" />Download CSV</a></>}>
      <div className="form-grid">
        <Fld label="From"><input type="date" value={from} onChange={e => setFrom(e.target.value)} /></Fld>
        <Fld label="To"><input type="date" value={to} onChange={e => setTo(e.target.value)} /></Fld>
      </div>
      <p className="muted small">Every payment attempt in the range: Paystack payments, failed attempts and payments recorded by staff, with reference, channel, amount and note.</p>
    </Modal>
  );
}

/* ---------------- Paystack keys (Super Admin) ---------------- */
/** Live check while typing: { ok, msg } (msg empty while the box is empty). */
const checkSecret = v => {
  const k = String(v || '').trim();
  if (!k) return { ok: true, msg: '' };
  if (/^pk_/.test(k)) return { ok: false, msg: 'This is the Public key. Paste the Secret key instead (sk_test_… or sk_live_…).' };
  if (/^(rk|whsec)_/.test(k)) return { ok: false, msg: 'This is not the Secret key. It starts with sk_test_ or sk_live_.' };
  if (!/^sk_(test|live)_/.test(k)) return { ok: false, msg: 'A Paystack Secret key starts with sk_test_ or sk_live_.' };
  if (!/^sk_(test|live)_[A-Za-z0-9]{20,100}$/.test(k)) return { ok: false, msg: 'The key looks incomplete or has extra characters. Copy it again.' };
  return { ok: true, msg: /^sk_live_/.test(k) ? 'Live secret key: real payments' : 'Test secret key: test payments only', good: true, live: /^sk_live_/.test(k) };
};
const checkWhsec = v => {
  const k = String(v || '').trim();
  if (!k) return { ok: true, msg: '' };
  if (!/^whsec_[A-Za-z0-9_-]{16,200}$/.test(k)) return { ok: false, msg: 'A webhook signing secret starts with whsec_.' };
  return { ok: true, msg: 'Webhook signing secret', good: true };
};

function KeyField({ id, label, tag, value, onChange, show, onShow, placeholder, check, current }) {
  const c = check(value);
  const state = !value.trim() ? '' : c.ok ? ' ok' : ' bad';
  return (
    <div className="pk-field">
      <div className="pk-label"><label htmlFor={id}>{label}</label><span>{tag}</span></div>
      {current && <div className="pk-current"><Ic n="shield" />Saved: <code>{current}</code></div>}
      <div className={`pk-input${state}`}>
        <Ic n="key" />
        <input id={id} type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value.trim())} placeholder={current ? 'Paste a new key to replace it' : placeholder}
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-describedby={`${id}-msg`} aria-invalid={state === ' bad' || undefined} />
        {value && <button type="button" className="pk-btn" onClick={() => onChange('')} aria-label={`Clear ${label}`} title="Clear"><Ic n="x" /></button>}
        <button type="button" className="pk-btn" onClick={onShow} aria-label={show ? `Hide ${label}` : `Show ${label}`} title={show ? 'Hide' : 'Show'}><Ic n={show ? 'eyeoff' : 'eye'} /></button>
      </div>
      <div id={`${id}-msg`} className={`pk-msg${state}`} aria-live="polite">{c.msg && <><Ic n={c.ok ? 'check' : 'x'} />{c.msg}</>}</div>
    </div>
  );
}

export function PaystackCard({ st, canEdit, onChange }) {
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [key, setKey] = useState('');
  const [wh, setWh] = useState('');
  const [show, setShow] = useState(false);
  const [showWh, setShowWh] = useState(false);
  const [busy, setBusy] = useState(false);
  const copy = t => navigator.clipboard?.writeText(t).then(() => toast('Copied'), () => {});
  const save = async () => {
    const k = key.trim();
    if (k && !/^sk_(test|live)_[A-Za-z0-9]+$/.test(k)) return toast(/^pk_/.test(k) ? 'That is the Public key. Paste the Secret key (starts with sk_test_ or sk_live_).' : 'That is not a Paystack Secret key. In Paystack › Settings › API Keys & Webhooks, copy the Secret key: it starts with sk_test_ (Test mode) or sk_live_.', 'err');
    setBusy(true);
    try {
      const r = await post('admin/settings/paystack', { secret_key: key.trim(), webhook_secret: wh.trim() });
      onChange(r.paystack); setKey(''); setWh(''); setEdit(false);
      toast(key.trim() ? `Paystack connected (${r.paystack.mode === 'live' ? 'LIVE' : 'TEST'} mode)` : 'Webhook signing secret saved');
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const remove = async what => {
    const wOnly = what === 'webhook';
    if (!(await confirmDialog({ title: wOnly ? 'Remove the webhook signing secret?' : 'Disconnect Paystack?', message: wOnly ? 'Webhooks will be checked with the secret key instead (X-Paystack-Signature).' : 'Visitors can no longer pay the booking fee online. "Pay now" falls back to your Mobile Money number.', confirmLabel: wOnly ? 'Remove' : 'Disconnect', danger: true }))) return;
    try { const r = await del('admin/settings/paystack' + (wOnly ? '?what=webhook' : '')); onChange(r.paystack); toast(wOnly ? 'Webhook secret removed' : 'Paystack disconnected'); } catch (e) { toast(e.message, 'err'); }
  };
  const open = edit || (!st.connected && !st.broken);
  return (
    <div className={`pstack full${st.connected && !st.broken ? ' on' : ''}`}>
      <div className="pstack-head">
        <span className="pstack-ic"><Ic n="wallet" /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>Paystack online payments</b>
          <div className="s">{st.connected
            ? <>Secret key <code>{st.masked}</code>{st.source === 'env' ? ' (from .env)' : ''}{st.updated_at ? ` · saved ${st.updated_at}` : ''}</>
            : <><b className="ps-off">Not connected.</b> Visitors can't pay online yet: "Pay now" shows your Mobile Money number instead, and staff mark payments by hand.</>}</div>
          <div className="s">Webhook signing secret: {st.webhook_secret ? <code>{st.webhook_masked}</code> : 'not set (webhooks are checked with the secret key)'}{st.webhook_source === 'env' ? ' (from .env)' : ''}</div>
        </div>
        {st.connected ? <span className={`tag ${st.mode === 'live' ? 'ok' : 'warn'}`}>{st.mode === 'live' ? 'LIVE' : 'TEST'}</span> : <span className="tag pay-failed">OFF</span>}
      </div>
      {(st.broken || st.webhook_broken) && <div className="note bad" style={{ marginTop: 10 }}><b>Paste the key again.</b> A saved {st.broken ? 'secret key' : 'webhook secret'} can no longer be read (the site's APP_KEY changed).{st.broken && st.connected ? ' The .env key is used meanwhile.' : ''}</div>}
      {st.connected && st.mode === 'test' && <p className="small" style={{ color: 'var(--warn)', margin: '10px 0 0' }}>Test mode: only Paystack test payments work and no real money is collected. Real Mobile Money numbers are <b>declined</b>: use MTN test number <b>055 123 4987</b> (no PIN or OTP) or test card 4084 0840 8408 4081 (CVV 408, PIN 0000, OTP 123456). Paste your <b>sk_live_</b> key to take real payments.</p>}

      {canEdit ? (open || st.broken ? (
        <div className="pstack-form">
          <KeyField id="psk" label="Secret key" tag={st.connected ? 'Leave empty to keep the current key' : 'Required'} value={key} onChange={setKey}
            show={show} onShow={() => setShow(v => !v)} placeholder="sk_test_…  or  sk_live_…" check={checkSecret} current={st.connected ? st.masked : ''} />
          <KeyField id="pwh" label="Webhook signing secret" tag="Optional" value={wh} onChange={setWh}
            show={showWh} onShow={() => setShowWh(v => !v)} placeholder="whsec_…" check={checkWhsec} current={st.webhook_secret ? st.webhook_masked : ''} />
          <p className="pk-help"><Ic n="help" />Copy them from Paystack › Settings › <b>API Keys & Webhooks</b>. The secret key is checked with Paystack, stored encrypted and never shown again: only the last 4 characters.</p>
          <div className="pk-actions">
            {(edit || st.broken) && st.connected && <button type="button" className="btn btn-ghost" onClick={() => { setEdit(false); setKey(''); setWh(''); }}>Cancel</button>}
            <button type="button" className="btn btn-primary" disabled={busy || (!key.trim() && !wh.trim()) || (key.trim() && !checkSecret(key).ok) || (wh.trim() && !checkWhsec(wh).ok)} onClick={save}>
              <Ic n={busy ? 'refresh' : 'key'} className={busy ? 'i spin' : 'i'} />{busy ? 'Checking with Paystack…' : st.connected ? 'Save keys' : 'Connect Paystack'}</button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setEdit(true)}><Ic n="swap" />Change keys</button>
          {st.webhook_source === 'admin' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove('webhook')}>Remove webhook secret</button>}
          {st.source === 'admin' && <button type="button" className="btn btn-danger btn-sm" onClick={() => remove('all')}>Disconnect</button>}
        </div>
      )) : <p className="muted small" style={{ marginTop: 10 }}>Only a Super Admin can change the payment keys.</p>}

      <div className="pstack-urls">
        {[['Webhook URL', 'Paste in Paystack › API Keys & Webhooks', st.webhook], ['Callback URL', 'Where visitors return after paying', st.callback]].map(([l, h, u]) => (
          <div key={l}><span>{l} <small>{h}</small></span>
            <div className="pk-url"><Ic n="link" /><code title={u}>{u}</code><button type="button" className="pk-btn" onClick={() => copy(u)} aria-label={`Copy ${l}`} title="Copy"><Ic n="copy" /></button></div></div>
        ))}
        {/localhost|127\.0\.0\.1/.test(st.webhook || '') && <p className="pk-help"><Ic n="help" />Paystack can't reach <b>localhost</b>, so webhooks only work on the live site. Locally, payments are confirmed when the visitor returns to the callback page.</p>}
      </div>
    </div>
  );
}

/* ---------------- Fee settings (Super Admin + Manager edit; others see it read-only) ---------------- */
export function FeeCard({ ps, onPaystack }) {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => get('admin/settings/tour-fee').then(r => { setD(r); setS(r.rows); onPaystack?.(r.paystack, r.can_paystack); }).catch(e => toast(e.message, 'err'));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <p className="muted full">Loading booking fee…</p>;
  const ro = !d.can_edit;
  const on = s.tour_fee_enabled === '1';
  const set = (k, v) => setS(x => ({ ...x, [k]: v }));
  const save = async () => {
    const amt = Number(s.tour_fee_amount);
    if (on && !(amt >= d.limits.min && amt <= d.limits.max)) return toast(`The fee must be between GH₵ ${d.limits.min.toFixed(2)} and GH₵ ${d.limits.max.toLocaleString('en-GH')}.`, 'err');
    if (s.tour_fee_pay_now !== '1' && s.tour_fee_pay_arrival !== '1') return toast('Keep at least one payment option on.', 'err');
    const old = Number(d.rows.tour_fee_amount);
    if (amt !== old && !(await confirmDialog({ title: `Change the fee to ${ghs(amt)}?`, message: `New bookings pay ${ghs(amt)} from now on. Existing bookings keep the amount they were booked with (${ghs(old)}).`, confirmLabel: 'Change fee' }))) return;
    setBusy(true);
    try { const r = await post('admin/settings/tour-fee', { data: s }); setS(r.rows); setD(x => ({ ...x, rows: r.rows })); toast(r.changed ? 'Booking fee saved: open websites update now' : 'Nothing changed'); }
    catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const dirty = Object.keys(s).some(k => String(s[k] ?? '') !== String(d.rows[k] ?? ''));
  const now = s.tour_fee_pay_now === '1', arr = s.tour_fee_pay_arrival === '1';
  const live = ps?.connected && !ps?.broken;
  return (
    <div className="fee-card full">
      <div className="fee-top">
        <div className={`fee-amount${on ? '' : ' off'}`}>
          <span>Booking fee per tour</span>
          <div><b>GH₵</b><input type="number" min={d.limits.min} max={d.limits.max} step="0.01" value={s.tour_fee_amount ?? ''} disabled={!on || ro}
            onChange={e => set('tour_fee_amount', e.target.value)} aria-label="Booking fee in Ghana cedis" /></div>
          <small>Between GH₵ {d.limits.min.toFixed(2)} and GH₵ {d.limits.max.toLocaleString('en-GH')}</small>
        </div>
        <div className="fee-onoff">
          <Switch checked={on} disabled={ro} onChange={v => set('tour_fee_enabled', v ? '1' : '0')} label={on ? 'Fee on' : 'Fee off'} />
          <p>{on ? <>New bookings pay <b>{ghs(s.tour_fee_amount)}</b>. Existing bookings keep the amount they were booked with.</> : 'Tours are free to book.'}</p>
        </div>
      </div>

      <div className={on ? '' : 'st-dim'}>
        <span className="fl">How visitors can pay</span>
        <div className="fee-tiles">
          <div className={`fee-tile${now ? ' on' : ''}`}>
            <span className="ft-ic"><Ic n="wallet" /></span>
            <span className="ft-txt"><b>Pay now</b><small>{live ? 'Mobile Money or card through Paystack' : s.pay_momo_number ? `Mobile Money transfer to ${s.pay_momo_number}` : 'Payment details sent on WhatsApp'}</small></span>
            <Switch checked={now} disabled={ro || !on} onChange={v => set('tour_fee_pay_now', v ? '1' : '0')} aria-label="Allow pay now" />
          </div>
          <div className={`fee-tile${arr ? ' on' : ''}`}>
            <span className="ft-ic"><Ic n="pin" /></span>
            <span className="ft-txt"><b>Pay on arrival</b><small>Cash or MoMo to the agent (in-person tours)</small></span>
            <Switch checked={arr} disabled={ro || !on} onChange={v => set('tour_fee_pay_arrival', v ? '1' : '0')} aria-label="Allow pay on arrival" />
          </div>
        </div>
        {on && now && ps && !live && <div className="note warn" style={{ margin: '10px 0 0' }}><Ic n="help" /><span><b>No online checkout yet.</b> Paystack is not connected, so “Pay now” shows {s.pay_momo_number ? 'your Mobile Money number' : 'a WhatsApp message'} instead of the Paystack payment page. Connect your secret key below.</span></div>}
        <p className="muted small" style={{ margin: '8px 0 0' }}><Ic n="video" /> Video call tours always pay before the call.</p>
      </div>

      <div className="form-grid">
        <Fld label="Note shown to visitors" full><input value={s.tour_fee_note || ''} disabled={ro} maxLength={300} onChange={e => set('tour_fee_note', e.target.value)} placeholder="e.g. Deducted from your first rent payment" /></Fld>
        <Fld label="Mobile Money number" hint="Used only while Paystack is not connected"><input value={s.pay_momo_number || ''} disabled={ro} onChange={e => set('pay_momo_number', e.target.value)} placeholder="e.g. 024 000 0000" /></Fld>
        <Fld label="Mobile Money account name"><input value={s.pay_momo_name || ''} disabled={ro} onChange={e => set('pay_momo_name', e.target.value)} placeholder="e.g. Leonards Homes Ltd" /></Fld>
      </div>

      <div className="fee-foot">
        {ro ? <p className="muted small"><Ic n="key" /> Only a Super Admin or Manager can change the booking fee.</p> : <>
          <span className="muted small">{dirty ? 'Unsaved fee changes' : 'Saved'}</span>
          {dirty && <button type="button" className="btn btn-ghost" onClick={() => setS(d.rows)} disabled={busy}>Discard</button>}
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy || !dirty}><Ic n="check" />{busy ? 'Saving…' : 'Save booking fee'}</button>
        </>}
      </div>
    </div>
  );
}

/** Settings block: fee + Paystack keys. */
export function FeeSettings() {
  const [ps, setPs] = useState(null);
  const [canPs, setCanPs] = useState(false);
  return <>
    <FeeCard ps={ps} onPaystack={(p, c) => { setPs(p); setCanPs(!!c); }} />
    {ps && <PaystackCard st={ps} canEdit={canPs} onChange={setPs} />}
  </>;
}

/** Tour Bookings: "Booking fee" button for Super Admin / Manager. */
export function FeeButton() {
  const { user } = useAdmin();
  const [open, setOpen] = useState(false);
  if (!(user.developer || ['super_admin', 'manager'].includes(user.role))) return null;
  return <>
    <button className="btn btn-outline btn-sm" onClick={() => setOpen(true)}><Ic n="wallet" />Booking fee</button>
    {open && <Modal open onClose={() => setOpen(false)} title="Tour booking fee & payments" size="lg" labelledBy="fee-dlg"><div className="form-grid"><FeeSettings /></div></Modal>}
  </>;
}
