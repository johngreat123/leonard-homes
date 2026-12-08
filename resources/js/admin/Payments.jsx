/* Payments: every tour booking fee payment and attempt (Paystack + recorded by staff), with totals,
 * status tabs, date range, search, details drawer, staff changes (PaymentDialog) and CSV export. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { BASE, get } from '../shared/api';
import { Empty, Modal, useToast } from '../shared/ui';
import Loading from './Loading';
import { Ic, Kpi, TableSearch } from './ui';
import { useLive } from './context';
import { PAY_LABEL, PayBadge, PaymentDialog } from './TourFee';

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const when = s => s ? new Date(String(s).replace(' ', 'T')).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const tourDay = (d, t) => d ? `${new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}${t ? ' · ' + t : ''}` : '—';
const ST_LABEL = { paid: 'Paid', pending: 'Pending', failed: 'Failed', refunded: 'Refunded', waived: 'Waived', duplicate: 'Duplicate', unpaid: 'Back to unpaid' };
const stClass = s => `tag pay-${s === 'duplicate' ? 'failed' : s === 'unpaid' ? 'unpaid' : s}`;

function presets() {
  const t = new Date(), y = t.getFullYear(), m = t.getMonth();
  const day = n => { const d = new Date(t); d.setDate(d.getDate() - n); return ymd(d); };
  return [
    ['today', 'Today', ymd(t), ymd(t)],
    ['7', 'Last 7 days', day(6), ymd(t)],
    ['month', 'This month', ymd(new Date(y, m, 1)), ymd(t)],
    ['last', 'Last month', ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))],
    ['year', 'This year', ymd(new Date(y, 0, 1)), ymd(t)],
  ];
}

export default function Payments() {
  const toast = useToast();
  const P = useMemo(presets, []);
  const [range, setRange] = useState({ key: 'month', from: P[2][2], to: P[2][3] });
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [qd, setQd] = useState('');
  const [page, setPage] = useState(1);
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(null);
  const [edit, setEdit] = useState(null);
  const seq = useRef(0);

  useEffect(() => { const t = setTimeout(() => setQd(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setPage(1); }, [range.from, range.to, status, qd]);

  const load = () => {
    const n = ++seq.current; setBusy(true);
    const p = new URLSearchParams({ from: range.from, to: range.to, page });
    if (status) p.set('status', status);
    if (qd) p.set('q', qd);
    get('admin/tours/payments?' + p).then(r => { if (n === seq.current) setD(r); }).catch(e => toast(e.message, 'err')).finally(() => n === seq.current && setBusy(false));
  };
  useEffect(load, [range.from, range.to, status, qd, page]); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('tours', x => { if (['paid', 'payment', 'updated', 'created'].includes(x?.action)) load(); }, [range.from, range.to, status, qd, page]);

  if (!d) return <Loading />;
  const t = d.totals;
  const tabs = [['', 'All', t.all_n], ['paid', 'Paid', t.collected_n], ['pending', 'Pending', t.pending_n], ['failed', 'Failed', t.failed_n], ['refunded', 'Refunded', t.refunded_n], ['waived', 'Waived', t.waived_n]];
  const exportUrl = `${BASE}/api/admin/tours/payments/export?from=${range.from}&to=${range.to}`;
  const tourOf = r => ({ id: r.booking_id, payment_status: r.payment_status, payment_option: r.payment_option, fee_amount_pesewas: r.fee_amount_pesewas, fee_amount: r.fee_amount, payment_method: r.payment_method });

  return (
    <>
      {!d.paystack.ready && <div className="note"><Ic n="help" /><span><b>Paystack is not connected.</b> Visitors can't pay online, so only payments recorded by staff appear here. Connect it in Site Settings › Booking fee & payments.</span></div>}
      {d.paystack.ready && d.paystack.mode === 'test' && <div className="note info"><Ic n="help" /><span><b>Test mode.</b> Payments here are Paystack test payments: no real money.</span></div>}

      <div className="kpis pm-kpis">
        <Kpi icon="wallet" value={t.collected} label={`Collected · ${t.collected_n} paid`} />
        <Kpi icon="clock" value={t.pending_n} label="Pending (checkout opened)" />
        <Kpi icon="x" value={t.failed_n} label="Failed or abandoned" />
        <Kpi icon="refresh" value={t.refunded} label={`Refunded · ${t.refunded_n}`} />
      </div>

      <div className="card panel">
        <div className="panel-head">
          <div><h2>Tour booking fee payments</h2><p>{d.total} {d.total === 1 ? 'payment' : 'payments'} · {new Date(d.from + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} – {new Date(d.to + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p></div>
          <div className="tools">
            <TableSearch value={q} onChange={setQ} placeholder="Reference, name, phone, property or T12…" />
            <button className="btn btn-outline btn-sm" onClick={load} aria-label="Refresh" title="Refresh" disabled={busy}><Ic n="refresh" className={busy ? 'i spin' : 'i'} /></button>
            <a className="btn btn-outline btn-sm" href={exportUrl} download><Ic n="download" />CSV</a>
          </div>
        </div>

        <div className="pm-filters">
          <div className="seg" role="tablist" aria-label="Payment status">
            {tabs.map(([k, l, n]) => <button key={k || 'all'} type="button" role="tab" aria-selected={status === k} aria-pressed={status === k} onClick={() => setStatus(k)}>{l}<span className="pm-n">{n}</span></button>)}
          </div>
          <div className="pm-range">
            <select value={range.key} onChange={e => { const p = P.find(x => x[0] === e.target.value); setRange(p ? { key: p[0], from: p[2], to: p[3] } : { ...range, key: 'custom' }); }} aria-label="Date range">
              {P.map(([k, l]) => <option key={k} value={k}>{l}</option>)}<option value="custom">Custom dates…</option>
            </select>
            {range.key === 'custom' && <>
              <input type="date" value={range.from} max={range.to} onChange={e => setRange({ ...range, from: e.target.value })} aria-label="From" />
              <span className="muted">to</span>
              <input type="date" value={range.to} min={range.from} onChange={e => setRange({ ...range, to: e.target.value })} aria-label="To" />
            </>}
          </div>
        </div>

        {!d.rows.length ? <Empty icon="card">{qd ? `No payments match “${qd}”.` : status ? `No ${ST_LABEL[status].toLowerCase()} payments in this period.` : 'No payments in this period yet.'}</Empty> : (
          <div className={`table-wrap${busy ? ' pm-busy' : ''}`}>
            <table className="stack pm-table">
              <thead><tr><th>Date</th><th>Customer</th><th>Tour</th><th>Amount</th><th>Method</th><th>Status</th><th>Reference</th><th /></tr></thead>
              <tbody>{d.rows.map(r => (
                <tr key={r.id} onClick={() => setView(r)} className="pm-row">
                  <td data-label="Date"><b>{when(r.paid_at || r.created_at)}</b><div className="s">{r.paid_at ? 'paid' : 'started'}</div></td>
                  <td data-label="Customer"><b>{r.name}</b><div className="s">{r.phone}</div></td>
                  <td data-label="Tour"><span className="pm-tour">#T{r.booking_id}</span> {r.property_title}<div className="s">{tourDay(r.tour_date, r.time_slot)}{r.tour_type === 'video' ? ' · video call' : ''}</div></td>
                  <td data-label="Amount" className="pm-amt"><b>{r.amount}</b></td>
                  <td data-label="Method">{r.channel_label}{r.detail && <div className="s">{r.detail}</div>}{r.recorded_by_name && <div className="s">by {r.recorded_by_name}</div>}</td>
                  <td data-label="Status"><span className={stClass(r.status)}>{ST_LABEL[r.status] || r.status}</span></td>
                  <td data-label="Reference"><code className="pm-ref">{r.reference}</code></td>
                  <td className="pm-go"><Ic n="right" /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}

        {d.pages > 1 && (
          <div className="pm-pager">
            <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><Ic n="left" />Newer</button>
            <span className="muted small">Page {d.page} of {d.pages}</span>
            <button className="btn btn-ghost btn-sm" disabled={page >= d.pages} onClick={() => setPage(p => p + 1)}>Older<Ic n="right" /></button>
          </div>
        )}
      </div>

      {view && (
        <Modal open onClose={() => setView(null)} title={`Payment ${view.reference}`} labelledBy="pm-dlg"
          actions={<>
            <button className="btn btn-ghost" onClick={() => setView(null)}>Close</button>
            <button className="btn btn-primary" onClick={() => { setEdit(tourOf(view)); setView(null); }}><Ic n="wallet" />Booking fee & history</button>
          </>}>
          <div className="pm-detail-top"><span className={stClass(view.status)}>{ST_LABEL[view.status] || view.status}</span><b className="pm-big">{view.amount}</b></div>
          <dl className="pm-dl">
            <div><dt>Reference</dt><dd><code>{view.reference}</code><button type="button" className="pk-btn" title="Copy" aria-label="Copy reference" onClick={() => navigator.clipboard?.writeText(view.reference).then(() => toast('Copied'))}><Ic n="copy" /></button></dd></div>
            {view.paystack_transaction_id && <div><dt>Paystack ID</dt><dd>{view.paystack_transaction_id}</dd></div>}
            <div><dt>Method</dt><dd>{view.channel_label}{view.detail ? ` · ${view.detail}` : ''}</dd></div>
            {view.gateway && <div><dt>Paystack says</dt><dd>{view.gateway}</dd></div>}
            <div><dt>Started</dt><dd>{when(view.created_at)}</dd></div>
            <div><dt>Paid</dt><dd>{view.paid_at ? when(view.paid_at) : '—'}</dd></div>
            {view.recorded_by_name && <div><dt>Recorded by</dt><dd>{view.recorded_by_name}</dd></div>}
            {view.note && <div className="full"><dt>Note</dt><dd>{view.note}</dd></div>}
          </dl>
          <h3 className="pay-dlg-h">Booking #T{view.booking_id}</h3>
          <dl className="pm-dl">
            <div><dt>Customer</dt><dd>{view.name}</dd></div>
            <div><dt>Phone</dt><dd><a href={`tel:${view.phone}`}>{view.phone}</a></dd></div>
            {(view.email || view.customer_email) && <div><dt>Email</dt><dd>{view.email || view.customer_email}</dd></div>}
            <div><dt>Tour</dt><dd>{tourDay(view.tour_date, view.time_slot)}{view.tour_type === 'video' ? ' · video call' : ' · in person'}</dd></div>
            <div className="full"><dt>Property</dt><dd>{view.property_title}</dd></div>
            <div className="full"><dt>Booking fee now</dt><dd><PayBadge r={view} /></dd></div>
          </dl>
          {view.status !== view.payment_status && view.status !== 'duplicate' && <p className="muted small">This is one attempt. The booking's fee is now <b>{PAY_LABEL[view.payment_status] || view.payment_status}</b>.</p>}
        </Modal>
      )}
      {edit && <PaymentDialog tour={edit} onClose={() => setEdit(null)} onSaved={load} />}
    </>
  );
}
