/* Where Paystack sends the visitor back after paying the tour booking fee.
 * The server verifies the payment with Paystack (amount + currency + reference); nothing in the address bar is trusted. */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon, WaIcon } from '../../shared/icons';
import { ApiError, BASE, get } from '../../shared/api';
import { track } from '../../shared/Carousel';
import { PayActions, SafetyNotice, TestPayNotice } from '../components';
import { useTitle } from './shared';

const when = s => s ? new Date(String(s).replace(' ', 'T')).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

export default function TourPayment() {
  useTitle('Tour booking payment | Leonards Homes');
  const [params] = useSearchParams();
  const ref = params.get('reference') || params.get('trxref') || '';
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [errKind, setErrKind] = useState('');   // 'missing' = no such reference; 'check' = could not check right now
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!ref) return;
    get('tours/payment/verify?reference=' + encodeURIComponent(ref)).then(r => {
      setD(r); setErr('');
      if (r.paid) track('tour_paid', { fee: r.fee });
    }).catch(e => {
      // Only a 404 means the reference is unknown. A server or network hiccup must not say "not found"
      // to someone who has just paid: offer to check again instead.
      setErrKind(e instanceof ApiError && e.status === 404 ? 'missing' : 'check'); setErr(e.message);
    });
  }, [ref, tries]);

  // Mobile Money can take a few seconds to confirm: check again a few times
  const pending = d && !d.paid && d.attempt_status === 'pending' && d.payment_option !== 'pay_on_arrival';
  useEffect(() => {
    if (!pending || tries >= 5) return;
    const t = setTimeout(() => setTries(n => n + 1), 5000);
    return () => clearTimeout(t);
  }, [pending, tries]);
  const waiting = pending && tries < 5;

  return (
    <div className="container pay-result">
      <div className="glass pay-card" role="status" aria-live="polite">
        {!ref ? (
          <><div className="tick"><Icon name="wallet" /></div><h1>Tour booking payment</h1>
            <p>This page opens by itself after you pay a tour booking fee on Paystack, and shows whether the payment went through.</p>
            <p className="muted small">To pay a booking fee, book a tour and choose <b>Pay now</b>. Already booked? Find it under <b>My booked tours</b>.</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Link className="btn btn-primary" to="/properties">Browse properties</Link>
              <a className="btn btn-ghost" href={`${BASE}/account/tours`}>My booked tours</a>
            </div></>
        ) : err && errKind === 'missing' ? (
          <><div className="tick bad"><Icon name="x" /></div><h1>Payment not found</h1><p>{err}</p>
            <Link className="btn btn-primary" to="/">Back to the homepage</Link></>
        ) : err ? (
          <><div className="tick"><Icon name="wallet" /></div><h1>We couldn't check your payment yet</h1>
            <p>If you completed the payment on Paystack, your money is safe and your booking is kept. Please check again in a moment.</p>
            <p className="muted small">Reference <code>{ref}</code></p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={() => { setErr(''); setErrKind(''); setD(null); setTries(n => n + 1); }}>Check again</button>
              <a className="btn btn-ghost" href={`${BASE}/account/tours`}>My booked tours</a>
            </div></>
        ) : !d ? (
          <><div className="spinner" aria-hidden="true" /><h1>Checking your payment…</h1><p>Please wait a moment.</p></>
        ) : d.paid ? (
          <><div className="tick"><Icon name="check" /></div>
            <h1 className="pay-ok">Payment received · {d.amount}</h1>
            <p>Thank you! Your tour is booked and our team will confirm it shortly.</p>
            <dl className="pay-facts">
              <div><dt>Reference</dt><dd><code>{d.reference}</code></dd></div>
              <div><dt>Paid on</dt><dd>{when(d.paid_at)}</dd></div>
              <div><dt>Paid with</dt><dd>{d.channel}</dd></div>
              <div><dt>Tour</dt><dd>{d.when}</dd></div>
              <div><dt>Property</dt><dd>{d.property}</dd></div>
              <div><dt>Booking</dt><dd>{d.ref}</dd></div>
            </dl>
            <div className="pay-actions">
              {d.receipt_url && <a className="btn btn-primary" href={d.receipt_url} target="_blank" rel="noopener"><Icon name="download" size={18} />Download receipt</a>}
              {d.whatsapp && <a className="btn btn-wa" href={d.whatsapp} target="_blank" rel="noopener noreferrer"><WaIcon />Confirm on WhatsApp</a>}
              <Link className="btn btn-outline" to="/properties">Browse more properties</Link>
            </div></>
        ) : d.payment_option === 'pay_on_arrival' ? (
          <><div className="tick"><Icon name="wallet" /></div><h1>Tour booked</h1>
            <p>Your tour of <b>{d.property}</b> on <b>{d.when}</b> (ref <b>{d.ref}</b>) is booked. Please pay the booking fee of <b>{d.amount}</b> when you arrive.</p>
            <div className="pay-actions">
              {d.whatsapp && <a className="btn btn-wa" href={d.whatsapp} target="_blank" rel="noopener noreferrer"><WaIcon />Confirm on WhatsApp</a>}
              <Link className="btn btn-outline" to="/">Back to the homepage</Link>
            </div></>
        ) : waiting ? (
          <><div className="spinner" aria-hidden="true" /><h1>Waiting for confirmation…</h1>
            <p>If you paid with Mobile Money, approve the prompt on your phone. This page updates by itself.</p></>
        ) : (
          <><div className="tick bad"><Icon name="x" /></div>
            <h1>{d.attempt_status === 'pending' ? 'Payment not confirmed yet' : 'Payment not completed'}</h1>
            <p>Your tour of <b>{d.property}</b> on <b>{d.when}</b> (ref <b>{d.ref}</b>) is saved, but the booking fee of <b>{d.amount}</b> {d.attempt_status === 'pending' ? 'has not been confirmed by Paystack yet. If money left your account, do not pay again: we will confirm it automatically, or contact us with the reference below.' : 'was not paid. No money was taken.'}</p>
            {d.reference && <p className="muted small">Payment reference: <code>{d.reference}</code></p>}
            {d.mine && d.can_pay_online && <TestPayNotice />}
            {d.mine && d.can_pay_online ? <PayActions id={d.id} onLater={setD} allowLater={!d.video} />
              : <p className="muted">Please call or WhatsApp us to finish your booking.</p>}
            {d.whatsapp && <p style={{ marginTop: 12 }}><a className="link-btn" href={d.whatsapp} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a></p>}</>
        )}
        {d && <SafetyNotice variant="inline" />}
      </div>
    </div>
  );
}
