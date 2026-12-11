/* Where Paystack's full payment page sends the visitor back (used when the payment popup could not open on our page).
 * The result itself is shown by <PaymentStatus>, shared with the booking form. */
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../../shared/icons';
import { BASE } from '../../shared/api';
import { PaymentStatus } from '../components';
import { useTitle } from './shared';

export default function TourPayment() {
  useTitle('Tour booking payment | Leonards Homes');
  const [params] = useSearchParams();
  const ref = params.get('reference') || params.get('trxref') || '';
  return (
    <div className="container pay-result">
      {ref ? <PaymentStatus key={ref} reference={ref} /> : (
        <div className="glass pay-card">
          <div className="tick"><Icon name="wallet" /></div><h1>Tour booking payment</h1>
          <p>This page shows whether a tour booking fee was paid.</p>
          <p className="muted small">To pay a booking fee, book a tour and choose <b>Pay now</b>. Already booked? Find it under <b>My booked tours</b>.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Link className="btn btn-primary" to="/properties">Browse properties</Link>
            <a className="btn btn-ghost" href={`${BASE}/account/tours`}>My booked tours</a>
          </div>
        </div>
      )}
    </div>
  );
}
