import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, SOCIAL, WaIcon } from '../shared/icons';
import { ApiError, asset, BASE, get, money, post, STATUS_LABEL, TYPE_LABEL } from '../shared/api';
import Carousel, { track, useIsMobile } from '../shared/Carousel';
import { useDialog } from '../shared/hooks';
import { loadPaystack, openPaystack } from '../shared/paystack';
import Captcha, { resetCaptcha } from '../shared/Captcha';
import { useSite } from './SiteContext';

/* ---------- Property card ---------- */
export function PropertyCard({ p, reveal = true }) {
  const { openTour, openEnquiry } = useSite();
  const closed = ['sold', 'rented'].includes(p.status);
  const to = `/property/${p.id}`;
  return (
    <article className={`card${closed ? ' is-closed' : ''}`} data-pid={p.id} {...(reveal ? { 'data-reveal': '' } : {})}>
      <Link to={to} className="card-img" data-track="click_property_card" aria-label={`${p.title}, ${p.location || ''}`}>
        <img loading="lazy" decoding="async" src={asset(p.cover_thumb || p.cover)} srcSet={p.cover_thumb && p.cover && p.cover_thumb !== p.cover ? `${asset(p.cover_thumb)} 400w, ${asset(p.cover)} 1600w` : undefined}
          sizes="(max-width:600px) 90vw, (max-width:1080px) 45vw, 380px" alt={`${p.title}${p.location ? `, ${p.location}` : ''}`} width="400" height="300" />
        <span className={`badge ${p.type}`}>{TYPE_LABEL[p.type] || p.type}</span>
        {p.status !== 'available' && <span className={`status-ribbon ${p.status}`}>{STATUS_LABEL[p.status]}</span>}
        <span className="price-tag">{money(p.price, p.type)}</span>
        {p.photo_count > 1 && <span className="photo-count"><Icon name="camera" />{p.photo_count}</span>}
      </Link>
      <div className="card-body">
        <h3><Link to={to} data-track="click_property_card">{p.title}</Link></h3>
        {p.location && <div className="loc"><Icon name="pin" />{p.location}</div>}
        <div className="feats">
          {p.beds && <span><Icon name="bed" />{p.beds} Beds</span>}
          {p.baths && <span><Icon name="bath" />{p.baths} Baths</span>}
          {p.size && <span><Icon name="size" />{p.size}</span>}
          {p.furnishing && !p.size && <span><Icon name="sofa" />{p.furnishing}</span>}
        </div>
        <div className="card-actions">
          {closed
            ? <Link to={to} className="btn btn-outline">View details</Link>
            : <>
              <button type="button" className="btn btn-primary" data-track="click_book_tour" onClick={() => openTour(p)}><Icon name="calendar" />Book a Tour</button>
              <Link to={to} className="btn btn-outline">Details</Link>
              <button type="button" className="btn btn-outline btn-icon" data-track="click_enquire" onClick={() => openEnquiry(p)} aria-label={`Enquire about ${p.title}`} title="Enquire"><Icon name="mail" /></button>
            </>}
        </div>
      </div>
    </article>
  );
}

/** Grid on tablet/desktop, swipeable card carousel on phones. */
export function PropertyGrid({ items, loading, empty = 'No properties match yet. Please check back soon.', label = 'Properties' }) {
  const mobile = useIsMobile();
  if (loading) return <div className="grid-3">{[0, 1, 2].map(i => <div className="skeleton" key={i} />)}</div>;
  if (!items?.length) return <p className="empty">{empty}</p>;
  if (mobile && items.length > 1) {
    return <Carousel className="card-carousel" label={label} items={items} arrows={false} autoplay={4500} renderItem={p => <PropertyCard p={p} reveal={false} />} />;
  }
  return <div className="grid-3">{items.map(p => <PropertyCard key={p.id} p={p} />)}</div>;
}

export function SectionHead({ eyebrow, title, accent, text }) {
  return (
    <div className="section-head" data-reveal="">
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h2>{title} {accent && <span className="grad-text">{accent}</span>}</h2>
      {text && <p>{text}</p>}
    </div>
  );
}

export function Socials({ s }) {
  const list = ['facebook', 'instagram', 'youtube', 'tiktok'].filter(k => s[k]);
  if (!list.length) return null;
  return (
    <div className="socials">
      {list.map(k => <a key={k} href={s[k]} target="_blank" rel="noopener noreferrer" aria-label={k[0].toUpperCase() + k.slice(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={SOCIAL[k]} /></svg></a>)}
    </div>
  );
}

/* ---------- Enquiry form (leads) ---------- */
const INTERESTS = ['Buying', 'Renting', 'Airbnb / Hostel', 'Land', 'Custom build', 'Property management', 'Listing my property'];
/* ---------- Official contacts + anti-scam protection ----------
 * Leonards Homes only calls from its official phone (Site Settings › Phone 1) and only uses its official
 * WhatsApp (Site Settings › WhatsApp). Every form asks the visitor to confirm the number we will call. */
export const fmtPhone = v => { const d = String(v || '').replace(/\D/g, ''); return /^233\d{9}$/.test(d) ? `+233 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : String(v || ''); };
export function useOfficial() {
  const { settings: s } = useSite();
  return { call: s.phone1 || '', wa: s.whatsapp ? fmtPhone(s.whatsapp) : '', waLink: s.whatsapp ? `https://wa.me/${s.whatsapp}` : '' };
}

/** Anti-scam notice. variant: "box" (full card), "inline" (one short paragraph), "footer". */
export function SafetyNotice({ variant = 'box' }) {
  const o = useOfficial();
  if (!o.call && !o.wa) return null;
  const nums = <>{o.call && <>call <b>{o.call}</b></>}{o.call && o.wa && ' or '}{o.wa && <>WhatsApp <b>{o.wa}</b></>}</>;
  if (variant === 'inline') return (
    <p className="safe-inline"><Icon name="shield" size={16} /><span>For your safety, Leonards Homes will only contact you by {nums}. We never ask you to pay without first calling you from <b>{o.call || o.wa}</b> to confirm. Any other number claiming to be us is a scam.</span></p>
  );
  if (variant === 'footer') return (
    <p className="safe-footer"><Icon name="shield" size={15} /><span><b>Beware of scams:</b> our only official numbers are {nums}. We never ask for payment without first calling you from our official number.</span></p>
  );
  return (
    <aside className="safe-box" aria-label="Stay safe from scams">
      <div className="safe-head"><span><Icon name="shield" /></span><div><b>Stay safe: only trust these numbers</b><small>Leonards Homes official contacts</small></div></div>
      <div className="safe-nums">
        {o.call && <a href={'tel:' + o.call.replace(/\s/g, '')}><Icon name="phone" size={16} /><span><small>We call you from</small>{o.call}</span></a>}
        {o.wa && <a href={o.waLink} target="_blank" rel="noopener noreferrer"><WaIcon /><span><small>Our only WhatsApp</small>{o.wa}</span></a>}
      </div>
      <ul>
        <li>Any other number or WhatsApp claiming to be Leonards Homes is a <b>scam</b>.</li>
        <li>We will <b>never</b> ask you to pay for a property, deposit, rent or fee without first <b>calling you from {o.call || o.wa}</b> to confirm.</li>
        <li>Never send money to a personal number or account. If in doubt, call us on {o.call || o.wa}.</li>
      </ul>
    </aside>
  );
}

/** Shown before sending: confirm the number we will call, and which numbers we call from. */
function ConfirmCall({ phone }) {
  const o = useOfficial();
  const ref = useRef(null);
  useEffect(() => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, []);   // it can appear below the visible part of a popup
  return (
    <div className="confirm-call" role="alert" ref={ref}>
      <b><Icon name="phone" size={17} />Please confirm your number</b>
      <p>Our sales team will call you on <strong>{phone}</strong>. Is this correct? If not, change it above.</p>
      {(o.call || o.wa) && <p className="cc-official"><Icon name="shield" size={15} /><span>We will only contact you from <strong>{o.call || o.wa}</strong>{o.call && o.wa && <> or WhatsApp <strong>{o.wa}</strong></>}. Any other number is not Leonards Homes.</span></p>}
    </div>
  );
}

/** What visitors see after sending: who will call, on which number, from which number. */
function SentNote({ phone, what = 'Our sales team will call you' }) {
  const o = useOfficial();
  return <span className="notice ok sent-note" style={{ display: 'block' }}>Thank you! {what} on <b>{phone}</b>{o.call ? <> from <b>{o.call}</b></> : ''}{o.wa ? <> (WhatsApp <b>{o.wa}</b>)</> : ''}. Please ignore anyone who contacts you from another number.</span>;
}

export function EnquiryForm({ property, interest, heading = 'Send an enquiry', id = 'enquiry', compact = false, onClose, after = null }) {
  const me = useVisitor();
  const [state, setState] = useState({ busy: false, ok: '', err: '' });
  const [confirm, setConfirm] = useState(null);   // the phone number the visitor has confirmed
  const [msg, setMsg] = useState(property ? `I'm interested in: ${property.title}. Please send me more details.` : '');
  useEffect(() => { if (property) setMsg(`I'm interested in: ${property.title}. Please send me more details.`); }, [property?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async e => {
    e.preventDefault();
    const f = e.currentTarget, data = Object.fromEntries(new FormData(f));
    const phone = String(data.phone || '').trim();
    if (confirm !== phone) { setConfirm(phone); setState({ busy: false, ok: '', err: '' }); return; }   // step 1: confirm the number
    setState({ busy: true, ok: '', err: '' });
    try {
      try { await post('lead', { ...data, property_id: property?.id || '', property: property?.title || '' }); } finally { resetCaptcha(); }
      track('form_submit', { form: 'enquiry' }, { pid: property?.id });
      setState({ busy: false, ok: phone, err: '' });
      setConfirm(null); f.reset(); setMsg('');
    } catch (ex) {
      setState({ busy: false, ok: '', err: ex.message || 'Something went wrong. Please call or WhatsApp us.' });
    }
  };
  const button = <button className="btn btn-primary btn-block" type="submit" disabled={state.busy} data-track="click_enquire">{state.busy ? 'Sending…' : confirm ? <><Icon name="check" size={18} />Confirm and send</> : 'Send Enquiry'}</button>;
  const error = state.err && <span className="notice err" style={{ display: 'block' }}>{state.err}</span>;
  if (compact && state.ok) return (
    <div className="pop-scroll success" role="status">
      <div className="tick"><Icon name="check" /></div>
      <h3>Enquiry sent</h3>
      <p>We have your message and will get back to you shortly.</p>
      <SentNote phone={state.ok} />
      <button type="button" className="btn btn-primary" autoFocus onClick={onClose}>Done</button>
    </div>
  );
  const fields = (
    <>
      {heading && <h3>{heading}</h3>}
      <div className="row" key={me ? 'm1' : 'g1'}>
        <label className="field"><span>Full name</span><input name="name" required maxLength={120} autoComplete="name" defaultValue={me?.name || ''} /></label>
        <label className="field"><span>Phone / WhatsApp</span><input name="phone" type="tel" required maxLength={30} autoComplete="tel" pattern="[0-9+\s()\-]{7,30}" defaultValue={me?.phone || ''} /></label>
      </div>
      <div className="row" key={me ? 'm2' : 'g2'}>
        <label className="field"><span>Email (optional)</span><input name="email" type="email" maxLength={150} autoComplete="email" defaultValue={me?.email || ''} /></label>
        <label className="field"><span>I'm interested in</span>
          <select name="interest" defaultValue={interest || (property ? ({ rent: 'Renting', airbnb: 'Airbnb / Hostel', land: 'Land' }[property.type] || 'Buying') : 'Buying')}>
            {INTERESTS.map(i => <option key={i}>{i}</option>)}
          </select>
        </label>
      </div>
      <label className="field"><span>Message</span><textarea name="message" maxLength={2000} value={msg} onChange={e => setMsg(e.target.value)} placeholder="Tell us what you're looking for..." /></label>
      <input className="hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <Captcha />
      {confirm && <ConfirmCall phone={confirm} />}
    </>
  );
  const formProps = { id, 'data-form': 'enquiry', onSubmit: submit, onInput: e => e.target.name === 'phone' && setConfirm(null) };
  // In the popup only the middle scrolls: the send button is always in view
  if (compact) return (
    <form className="pop-form" {...formProps}>
      <div className="pop-scroll">{fields}{after}</div>
      <div className="pop-foot"><p role="status" aria-live="polite">{error}</p>{button}</div>
    </form>
  );
  return (
    <form className="form glass" {...formProps}>
      {fields}{button}
      <p role="status" aria-live="polite">{state.ok && <SentNote phone={state.ok} />}{error}</p>
    </form>
  );
}

/* ---------- Owner lead form: "Sell or let your property with us" ---------- */
export const OWNER_SERVICES = ['Sell my property', 'Rent out my property', 'Property management', 'Airbnb / short-let management'];
const OWNER_TYPES = ['House', 'Townhouse', 'Apartment', 'Studio', 'Land', 'Commercial', 'Hostel'];
export function OwnerForm({ heading = 'Tell us about your property', id, service }) {
  const me = useVisitor();
  const [svc, setSvc] = useState(() => {
    const fromLink = new URLSearchParams(location.search).get('service'); // e.g. from the homepage owner cards
    return [fromLink, service].find(x => x && OWNER_SERVICES.includes(x)) || OWNER_SERVICES[0];
  });
  const [state, setState] = useState({ busy: false, done: false, err: '' });
  const [confirm, setConfirm] = useState(null);
  const submit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const phone = String(data.phone || '').trim();
    if (confirm !== phone) { setConfirm(phone); return; }   // step 1: confirm the number we will call
    setState({ busy: true, done: false, err: '' });
    try {
      try { await post('owner-lead', { ...data, service: svc }); } finally { resetCaptcha(); }
      track('form_submit', { form: 'owner' });
      setState({ busy: false, done: phone, err: '' }); setConfirm(null);
    } catch (ex) { setState({ busy: false, done: false, err: ex.message || 'Something went wrong. Please call or WhatsApp us.' }); }
  };
  if (state.done) return (
    <div className="form glass success" role="status" id={id}>
      <div className="tick"><Icon name="check" /></div>
      <h3>Thank you! We'll be in touch.</h3>
      <p>A member of our property team will call you to talk about your property and the next steps. There is no obligation.</p>
      <SentNote phone={state.done} what="Our property team will call you" />
      <SafetyNotice variant="inline" />
      <button type="button" className="btn btn-ghost" onClick={() => setState({ busy: false, done: false, err: '' })}>Send another property</button>
    </div>
  );
  return (
    <form className="form glass owner-form" id={id} data-form="owner" onSubmit={submit} onInput={e => e.target.name === 'phone' && setConfirm(null)}>
      {heading && <h3>{heading}</h3>}
      <fieldset className="owner-svc">
        <legend className="field"><span>What would you like us to do?</span></legend>
        <div className="svc-grid">
          {OWNER_SERVICES.map(s => <button type="button" key={s} className="slot" aria-pressed={svc === s} onClick={() => setSvc(s)}>{s}</button>)}
        </div>
      </fieldset>
      <div className="row" key={me ? 'm' : 'g'}>
        <label className="field"><span>Full name</span><input name="name" required maxLength={120} autoComplete="name" defaultValue={me?.name || ''} /></label>
        <label className="field"><span>Phone / WhatsApp</span><input name="phone" type="tel" required maxLength={30} autoComplete="tel" pattern="[0-9+\s()\-]{7,30}" defaultValue={me?.phone || ''} /></label>
      </div>
      <div className="row" key={me ? 'm2' : 'g2'}>
        <label className="field"><span>Email (optional)</span><input name="email" type="email" maxLength={150} autoComplete="email" defaultValue={me?.email || ''} /></label>
        <label className="field"><span>Property type</span><select name="property_type" defaultValue="House">{OWNER_TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
      </div>
      <div className="row">
        <label className="field"><span>Location</span><input name="location" required maxLength={150} placeholder="e.g. East Legon, Accra" /></label>
        <label className="field"><span>Bedrooms (optional)</span><input name="bedrooms" type="number" min={0} max={50} inputMode="numeric" /></label>
      </div>
      <div className="row">
        <label className="field"><span>{svc === 'Sell my property' ? 'Expected price (GH₵, optional)' : 'Expected monthly rent (GH₵, optional)'}</span><input name="expected_price" type="number" min={0} step="any" inputMode="decimal" /></label>
        <label className="field"><span>Best time to call</span><select name="best_time" defaultValue="Any time">{['Any time', 'Morning', 'Afternoon', 'Evening'].map(t => <option key={t}>{t}</option>)}</select></label>
      </div>
      <label className="field"><span>Anything else? (optional)</span><textarea name="message" maxLength={2000} placeholder="Condition, documents (title / lease), when it is available…" /></label>
      <input className="hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <Captcha />
      {confirm && <ConfirmCall phone={confirm} />}
      <button className="btn btn-primary btn-block" type="submit" disabled={state.busy} data-track="click_enquire">{state.busy ? 'Sending…' : confirm ? <><Icon name="check" size={18} />Confirm and send</> : 'Request a call back'}</button>
      <p className="muted small" style={{ marginTop: 8 }}>Free, no obligation. Your details go only to the Leonards Homes property team.</p>
      <p role="status" aria-live="polite">{state.err && <span className="notice err" style={{ display: 'block' }}>{state.err}</span>}</p>
    </form>
  );
}

/* ---------- Book a Tour modal ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Signed-in member (from the account area), asked once per page load: pre-fills the tour form. */
let visitorReq = null;
function useVisitor() {
  const [me, setMe] = useState(null);
  useEffect(() => {
    visitorReq ??= get('visitor').then(r => r.member).catch(() => null);
    let on = true; visitorReq.then(m => on && setMe(m)); return () => { on = false; };
  }, []);
  return me;
}

/** Paystack TEST mode only: real numbers/cards are declined, so say which test details to use. */
export function TestPayNotice() {
  const { settings } = useSite();
  if (settings.pay_test !== '1') return null;
  return (
    <div className="test-pay" role="note">
      <b>Test mode: no real money is taken.</b> On the Paystack page use the test details, real numbers are declined:
      <ul>
        <li>Mobile Money: <b>MTN</b>, number <b className="mono">055 123 4987</b> (no PIN or OTP)</li>
        <li>Card: <b className="mono">4084 0840 8408 4081</b>, any future date, CVV <b className="mono">408</b>, PIN <b className="mono">0000</b>, OTP <b className="mono">123456</b></li>
      </ul>
    </div>
  );
}

export function TourForm({ property, onDone, onInfo, inline = false }) {
  const { settings } = useSite();
  const me = useVisitor();
  const blocked = useMemo(() => String(settings.tour_blocked_days ?? '0').split(',').filter(x => x !== '').map(Number), [settings.tour_blocked_days]);
  const slots = useMemo(() => String(settings.tour_slots || '09:00,10:00,11:00,12:00,13:00,14:00,15:00,16:00').split(',').map(s => s.trim()).filter(Boolean), [settings.tour_slots]);
  const ahead = +settings.tour_days_ahead || 60;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const max = new Date(today); max.setDate(max.getDate() + ahead);
  // Capacity: full days / full time slots (from the server; the server checks again when booking)
  const [avail, setAvail] = useState({ full_days: [], full_slots: {} });
  const loadAvail = () => get('tours/availability').then(r => setAvail({ full_days: r.full_days || [], full_slots: r.full_slots || {} })).catch(() => {});
  useEffect(() => { loadAvail(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dayFull = ds => avail.full_days.includes(ds);
  const slotFull = (ds, s) => (avail.full_slots[ds] || []).includes(s);
  const nextDates = useMemo(() => {
    const out = []; const d = new Date(today);
    while (out.length < 6 && d <= max) { if (!blocked.includes(d.getDay()) && !avail.full_days.includes(ymd(d))) out.push(new Date(d)); d.setDate(d.getDate() + 1); }
    return out;
  }, [blocked.join(), ahead, avail]); // eslint-disable-line react-hooks/exhaustive-deps
  const [date, setDate] = useState(nextDates[0] ? ymd(nextDates[0]) : '');
  useEffect(() => { if (date && dayFull(date) && nextDates[0]) setDate(ymd(nextDates[0])); }, [avail]); // eslint-disable-line react-hooks/exhaustive-deps
  const [slot, setSlot] = useState('');
  const [state, setState] = useState({ busy: false, err: '', done: null });
  const [confirm, setConfirm] = useState(null);
  const [checkout, setCheckout] = useState(null);   // booked, now paying: {access_code, pay_url, reference}
  const official = useOfficial();
  // Booking fee: pay now (Mobile Money / card online, or MoMo transfer) or pay on arrival
  // Shown for information only: the server copies the CURRENT fee onto the booking and charges exactly that
  const fee = settings.tour_fee_enabled === '1' ? +settings.tour_fee_amount || 0 : 0;
  const online = settings.pay_online === '1';
  const momo = !online && settings.pay_momo_number;
  const canNow = settings.tour_fee_pay_now !== '0';
  const canArrival = settings.tour_fee_pay_arrival !== '0';
  // In person: choose "Pay on arrival" (no payment now, pay the agent on site) or "Pay now" (each can be switched off by staff).
  // Video call: there is no arrival, so the fee is always paid before the tour.
  const [tourType, setTourType] = useState('in_person');
  const [choice, setChoice] = useState('pay_on_arrival');
  const video = tourType === 'video';
  const payOpt = video ? (canNow ? 'pay_now' : 'none') : !canArrival ? 'pay_now' : !canNow ? 'pay_on_arrival' : choice;
  const setPayOpt = setChoice;
  const needEmail = fee > 0 && payOpt === 'pay_now' && online;
  const beforeHow = online ? 'Mobile Money (MTN, Telecel, AirtelTigo) or card now, secured by Paystack'
    : momo ? `Send by Mobile Money to ${settings.pay_momo_number} after booking`
      : 'We send you Mobile Money payment details on WhatsApp';
  const ghs = n => 'GH₵ ' + Number(n).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const dObj = date ? new Date(date + 'T00:00:00') : null;
  const dateErr = !dObj ? '' : dObj < today ? 'Please choose today or a later date.' : dObj > max ? `Please choose a date within ${ahead} days.`
    : blocked.includes(dObj.getDay()) ? `Tours are not available on ${DAYS[dObj.getDay()]}s. Please choose another day.`
      : dayFull(date) ? 'That day is fully booked. Please choose another date.' : '';
  const now = new Date(), nowHM = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const slotPast = s => date === ymd(today) && s <= nowHM;
  useEffect(() => { if (slot && (slotPast(slot) || slotFull(date, slot))) setSlot(''); }, [date, avail]); // eslint-disable-line react-hooks/exhaustive-deps

  // Step-by-step: 1 Date & time, 2 Booking fee (only when there is a fee), 3 Your details + review
  const STEPS = fee > 0 ? [['when', 'Date & time'], ['pay', 'Booking fee'], ['you', 'Your details']] : [['when', 'Date & time'], ['you', 'Your details']];
  const [step, setStep] = useState(0);
  const cur = STEPS[Math.min(step, STEPS.length - 1)][0];
  const isLast = step >= STEPS.length - 1;
  const formRef = useRef(null);
  const toTop = () => requestAnimationFrame(() => {
    const f = formRef.current; if (!f) return;
    const box = f.closest('.pop') && f.querySelector('.pop-scroll');
    if (box) box.scrollTo({ top: 0, behavior: 'smooth' });
    else if (f.getBoundingClientRect().top < 80) f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  const stepErr = i => {
    if (STEPS[i][0] === 'when') return dateErr || (!date ? 'Please choose a date.' : !slot ? 'Please choose a time.' : '');
    return '';
  };
  const goTo = i => {
    if (i > step) for (let k = step; k < i; k++) { const m = stepErr(k); if (m) { setStep(k); setState(s => ({ ...s, err: m })); return; } }
    setStep(i); setConfirm(null); setState(s => ({ ...s, err: '' })); toTop();
  };
  const whenLabel = dObj ? `${dObj.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${slot ? ' at ' + slot : ''}` : '';

  useEffect(() => { if (needEmail && cur !== 'when') loadPaystack().catch(() => {}); }, [needEmail, cur]);   // ready before "Book & pay" is pressed

  // The popup shows the choices so far next to the form
  const payLabel = payOpt === 'pay_now' ? (online ? 'Pay now online (MoMo or card)' : 'Pay before the tour') : payOpt === 'pay_on_arrival' ? 'Pay on arrival' : '';
  const booked = !!(checkout || state.done);
  useEffect(() => {
    onInfo?.({ day: dObj && !dateErr ? dObj.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '', slot, type: video ? 'Video call' : 'In person', fee: fee > 0 ? ghs(fee) : '', pay: payLabel, booked });
  }, [date, dateErr, slot, video, fee, payLabel, booked]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async e => {
    e.preventDefault();
    if (!isLast) return goTo(step + 1);   // Enter key on an early step = Next
    for (let k = 0; k < STEPS.length - 1; k++) { const m = stepErr(k); if (m) { setStep(k); return setState(s => ({ ...s, err: m })); } }
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (needEmail && !data.email) return setState(s => ({ ...s, err: 'Please enter your email to pay online: Paystack sends your receipt there.' }));
    const phone = String(data.phone || '').trim();
    if (confirm !== phone) { setConfirm(phone); setState(s => ({ ...s, err: '' })); return; }   // step 1: confirm the number we will call
    setState({ busy: true, err: '', done: null });
    try {
      let r; try { r = await post('tour', { ...data, tour_date: date, time_slot: slot, property_id: property?.id || '', property: property?.title || '', payment_option: fee > 0 ? payOpt : '' }); } finally { resetCaptcha(); }
      track('form_submit', { form: 'tour', pay: fee > 0 ? payOpt : 'none' }, { pid: property?.id });
      if (r.pay_url) { setState({ busy: false, err: '', done: null }); setCheckout(r); toTop(); return; }   // pay in Paystack's window, on this page
      setState({ busy: false, err: '', done: r });
      onDone?.(r);
    } catch (ex) {
      if (ex instanceof ApiError && ex.status === 409) { loadAvail(); setConfirm(null); setStep(0); toTop(); }   // someone took the last place: refresh what's full, back to Date & time
      setState({ busy: false, err: ex instanceof ApiError ? ex.message : 'Something went wrong.', done: null });
    }
  };

  if (checkout) { const pay = <PaymentStatus checkout={checkout} inForm />; return inline ? pay : <div className="pop-scroll">{pay}</div>; }
  if (state.done) {
    const d = state.done;
    return (
      <div className={`success${inline ? '' : ' pop-scroll'}`} role="status">
        <div className="tick"><Icon name="check" /></div>
        <h3>Tour requested</h3>
        <p>We've received your request for <b>{d.when}</b> (ref <b>{d.ref || '#T' + d.id}</b>). Our team will confirm shortly.</p>
        {confirm && <SentNote phone={confirm} what="We will call you to confirm" />}
        {d.fee > 0 && d.payment_option === 'pay_on_arrival' && <p className="pay-note"><Icon name="wallet" size={18} />Booking fee of <b>{ghs(d.fee)}</b> to be paid on arrival.</p>}
        {d.fee > 0 && d.payment_option === 'pay_now' && !d.pay_url && !d.pay_error && (
          momo ? (
            <div className="pay-box">
              <b>Pay {ghs(d.fee)} before your tour by Mobile Money</b>
              <p>Send to <b>{settings.pay_momo_number}</b>{settings.pay_momo_name ? ` (${settings.pay_momo_name})` : ''} with reference <b>{d.ref}</b>. We'll confirm your payment and your tour.</p>
            </div>
          ) : (
            <div className="pay-box">
              <b>Pay {ghs(d.fee)} before your tour</b>
              <p>Our team will call you from <b>{official.call || official.wa}</b> and send the Mobile Money details from our official WhatsApp{official.wa ? <> <b>{official.wa}</b></> : ''}. Use reference <b>{d.ref}</b> when you pay. Never pay details sent from any other number.</p>
            </div>
          )
        )}
        {d.pay_error && <p className="notice err">{d.pay_error}</p>}
        {d.pay_error && <PayActions id={d.id} allowLater={!video && canArrival} onCheckout={setCheckout} onLater={x => setState(s => ({ ...s, done: { ...s.done, ...x, pay_error: '' } }))} />}
        {d.whatsapp && <a className="btn btn-wa" href={d.whatsapp} target="_blank" rel="noopener noreferrer" data-track="click_whatsapp"><WaIcon />Confirm on WhatsApp</a>}
        {d.linked
          ? <a className="track-link" href={`${BASE}/account/tours`}><Icon name="calendar" size={16} />See it in <b>My booked tours</b></a>
          : <p className="track-link">Want to follow this booking? <a href={`${BASE}/account/login?next=/tours`}><u>Log in</u></a> or <a href={`${BASE}/account/register?next=/tours`}><u>create a free account</u></a> on this device and it will appear under My booked tours.</p>}
      </div>
    );
  }
  const submitLabel = !state.busy && confirm ? <><Icon name="check" size={18} />Confirm and book</> : state.busy ? (payOpt === 'pay_now' && online && fee > 0 ? 'Opening secure payment…' : 'Booking…')
    : fee > 0 && payOpt === 'pay_now' && online ? <><Icon name="lock" size={18} />Book & pay {ghs(fee)}</>
      : fee > 0 && payOpt === 'pay_now' ? `Book ${video ? 'video tour' : 'tour'} · pay ${ghs(fee)} before`
        : fee > 0 && payOpt === 'pay_on_arrival' ? `Book tour · pay ${ghs(fee)} on arrival` : fee > 0 ? `Book ${video ? 'video tour' : 'tour'}` : 'Request tour';
  return (
    <form ref={formRef} onSubmit={submit} data-form="tour" className={`tw ${inline ? 'form glass' : 'pop-form'}`} onInput={e => e.target.name === 'phone' && setConfirm(null)} noValidate={!isLast}>
      {inline && <h3>Book a Tour</h3>}
      {inline && property && <p className="sub tw-prop"><Icon name="home" size={16} /> {property.title}{property.location ? `, ${property.location}` : ''}</p>}

      <ol className="tw-steps" aria-label="Booking steps" style={{ "--tw-n": STEPS.length }}>
        {STEPS.map(([k, l], i) => (
          <li key={k} className={i === step ? 'on' : i < step ? 'done' : ''}>
            <button type="button" onClick={() => i < step && goTo(i)} disabled={i > step} aria-current={i === step ? 'step' : undefined}>
              <span className="tw-n">{i < step ? <Icon name="check" size={14} /> : i + 1}</span><span className="tw-l">{l}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">Step {step + 1} of {STEPS.length}: <b>{STEPS[step][1]}</b></p>

      <div className="pop-scroll">
      {/* Step 1: date, time, tour type (always mounted so the form keeps every value) */}
      <div className="tw-step" hidden={cur !== 'when'}>
        <fieldset className="tw-fs">
          <legend className="field"><span>Choose a date</span></legend>
          <div className="slots tw-dates">
            {nextDates.map(d => (
              <button type="button" key={ymd(d)} className="slot" aria-pressed={date === ymd(d)} onClick={() => { setDate(ymd(d)); setState(s => ({ ...s, err: '' })); }}>
                <small>{d.toLocaleDateString('en-GB', { weekday: 'short' })}</small><b>{d.getDate()}</b><small>{d.toLocaleDateString('en-GB', { month: 'short' })}</small>
              </button>
            ))}
          </div>
          <label className={`field tw-other${dateErr ? ' invalid' : ''}`}><span>Or pick another date</span>
            <input type="date" value={date} min={ymd(today)} max={ymd(max)} onChange={e => setDate(e.target.value)} aria-describedby="dateErr" />
          </label>
          {dateErr && <p id="dateErr" className="notice err" style={{ marginTop: 8 }}>{dateErr}</p>}
        </fieldset>
        <fieldset className="tw-fs">
          <legend className="field"><span>Choose a time</span></legend>
          <div className="slots tw-times">
            {slots.map(s => { const full = !dateErr && slotFull(date, s);
              return <button type="button" key={s} className={`slot${full ? ' full' : ''}`} aria-pressed={slot === s} disabled={slotPast(s) || full} onClick={() => { setSlot(s); setState(x => ({ ...x, err: '' })); }}
                aria-label={full ? `${s}, fully booked` : undefined}>{s}{full && <small>Full</small>}</button>; })}
          </div>
        </fieldset>
        <fieldset className="tw-fs">
          <legend className="field"><span>Tour type</span></legend>
          <div className="pay-opts">
            {[['in_person', 'home', 'In person', 'Visit the property with our agent'], ['video', 'video', 'Video call', 'See it live from where you are']].map(([v, icon, label, text]) => (
              <label key={v} className={`pay-opt${tourType === v ? ' on' : ''}`}>
                <input type="radio" name="tour_type" value={v} checked={tourType === v} onChange={() => setTourType(v)} />
                <span className="po-ic"><Icon name={icon} /></span>
                <span><b>{label}</b><small>{text}</small></span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {/* Step 2: booking fee */}
      {fee > 0 && (
        <div className="tw-step" hidden={cur !== 'pay'}>
          <fieldset className="pay-choice">
            <legend className="field"><span>Tour booking fee: {ghs(fee)}</span></legend>
            {settings.tour_fee_note && <p className="pay-hint">{settings.tour_fee_note}</p>}
            <div className="pay-opts">
              {canArrival && <label className={`pay-opt${payOpt === 'pay_on_arrival' ? ' on' : ''}${video ? ' off' : ''}`}>
                <input type="radio" name="pay" value="pay_on_arrival" checked={payOpt === 'pay_on_arrival'} disabled={video} onChange={() => setPayOpt('pay_on_arrival')} />
                <span className="po-ic"><Icon name="wallet" /></span>
                <span><b>Pay on arrival</b>
                  <small>{video ? 'Only for in-person tours: a video call has no arrival' : 'Nothing to pay now. Pay the agent in cash or MoMo when you get there'}</small></span>
              </label>}
              {canNow && <label className={`pay-opt${payOpt === 'pay_now' ? ' on' : ''}`}>
                <input type="radio" name="pay" value="pay_now" checked={payOpt === 'pay_now'} onChange={() => setPayOpt('pay_now')} />
                <span className="po-ic"><Icon name="card" /></span>
                <span><b>Pay now</b><small>{beforeHow}</small>
                  <em className="po-tag">{video ? 'Required for video tours' : 'Slot secured'}</em></span>
              </label>}
            </div>
            {online && payOpt === 'pay_now' && settings.tour_hold && <p className="pay-hint" style={{ marginTop: 10 }}>The payment window opens on this page after you book. We hold your time for {settings.tour_hold} minutes while you pay.</p>}
            {online && payOpt === 'pay_now' && <TestPayNotice />}
            {video && canNow && <p className="pay-hint" style={{ marginTop: 10 }}><Icon name="video" size={15} /> Video call tours are paid before the call. We send the video link once the fee is received.</p>}
            {video && !canNow && <p className="pay-hint" style={{ marginTop: 10 }}><Icon name="video" size={15} /> For video call tours our team sends you the payment details before the call.</p>}
            <p className="pay-safe"><Icon name="lock" size={15} />Pay the booking fee only {online ? 'through the secure checkout on this website' : momo ? <>to <b>{settings.pay_momo_number}</b>{settings.pay_momo_name ? ` (${settings.pay_momo_name})` : ''}</> : 'with the details we send from our official WhatsApp'} or to the agent at the property. For anything else we always call you from <b>{official.call || official.wa}</b> first.</p>
          </fieldset>
        </div>
      )}

      {/* Step 3: your details + review */}
      <div className="tw-step" hidden={cur !== 'you'}>
        {me && <p className="signed-in"><Icon name="user" size={15} />Booking as <b>{me.name}</b>: this tour will appear in My booked tours.</p>}
        <div className="row2" key={me ? 'member' : 'guest'}>
          <label className="field"><span>Full name</span><input name="name" required maxLength={120} autoComplete="name" defaultValue={me?.name || ''} /></label>
          <label className="field"><span>Phone / WhatsApp</span><input name="phone" type="tel" required maxLength={30} autoComplete="tel" defaultValue={me?.phone || ''} /></label>
        </div>
        <label className="field" style={{ marginBottom: 14 }} key={me ? 'em' : 'eg'}><span>{needEmail ? 'Email (required to pay online)' : 'Email (optional)'}</span><input name="email" type="email" maxLength={150} autoComplete="email" required={needEmail} defaultValue={me?.email || ''} /></label>
        <label className="field" style={{ marginBottom: 14 }}><span>Note (optional)</span><textarea name="note" maxLength={1000} placeholder="Anything we should know?" style={{ minHeight: 70 }} /></label>
        {isLast && (
          <div className="tw-review">
            <div><span>When</span><b>{whenLabel || '—'}</b><button type="button" className="tw-edit" onClick={() => goTo(0)}>Change</button></div>
            <div><span>Tour</span><b>{video ? 'Video call' : 'In person'}</b><button type="button" className="tw-edit" onClick={() => goTo(0)}>Change</button></div>
            {fee > 0 && <div><span>Booking fee</span><b>{ghs(fee)}{payLabel ? ` · ${payLabel}` : ''}</b><button type="button" className="tw-edit" onClick={() => goTo(STEPS.findIndex(s => s[0] === 'pay'))}>Change</button></div>}
          </div>
        )}
        <input className="hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        {isLast && <Captcha />}
        {confirm && <ConfirmCall phone={confirm} />}
      </div>
      </div>

      <div className="pop-foot">
      {state.err && <p className="notice err" role="alert">{state.err}</p>}
      <div className="tw-nav">
        {step > 0 && <button type="button" className="btn btn-ghost" onClick={() => goTo(step - 1)} disabled={state.busy}><Icon name="left" size={18} />Back</button>}
        <button className="btn btn-primary tw-next" type="submit" disabled={state.busy}>
          {isLast ? submitLabel : <>Next: {STEPS[step + 1][1]}<Icon name="right" size={18} /></>}
        </button>
      </div>
      </div>
    </form>
  );
}

const paidWhen = s => s ? new Date(String(s).replace(' ', 'T')).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

/**
 * Pay the booking fee and show the result, without leaving the page.
 *  - checkout {access_code, pay_url, reference}: opens Paystack's popup, then checks the result (booking form);
 *  - reference only: just checks the result (the /tour/payment page, where Paystack's full page returns to).
 * The server verifies with Paystack (amount + currency + reference); what the popup or the address bar says is never trusted.
 */
export function PaymentStatus({ checkout: first = null, reference = '', inForm = false }) {
  const { settings } = useSite();
  const [checkout, setCheckout] = useState(first);   // the payment window open right now
  const [ref, setRef] = useState(reference || first?.reference || '');
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [errKind, setErrKind] = useState('');   // 'missing' = no such reference; 'check' = could not check right now
  const [tries, setTries] = useState(0);
  const opened = useRef('');
  const box = useRef(null);
  const H = inForm ? 'h3' : 'h1';

  useEffect(() => {
    if (!checkout || opened.current === checkout.reference) return;
    opened.current = checkout.reference;   // open each payment once
    openPaystack(checkout).then(how => {
      if (how === 'redirect') return;   // the browser is opening Paystack's full page
      // Also after a close without "success": Mobile Money may have been approved on the phone just before
      setRef(checkout.reference); setD(null); setErr(''); setErrKind(''); setTries(0); setCheckout(null);
      setTimeout(() => box.current?.focus(), 50);
    });
  }, [checkout]);

  useEffect(() => {
    if (checkout || !ref) return undefined;
    let on = true;
    get('tours/payment/verify?reference=' + encodeURIComponent(ref)).then(r => {
      if (!on) return;
      setD(r); setErr('');
      if (r.paid) track('tour_paid', { fee: r.fee });
    }).catch(e => {
      if (!on) return;
      // Only a 404 means the reference is unknown. A server or network hiccup must not say "not found"
      // to someone who has just paid: offer to check again instead.
      setErrKind(e instanceof ApiError && e.status === 404 ? 'missing' : 'check'); setErr(e.message);
    });
    return () => { on = false; };
  }, [checkout, ref, tries]);

  // Mobile Money can take a few seconds to confirm: check again a few times
  const pending = d && !d.paid && d.attempt_status === 'pending' && d.payment_option !== 'pay_on_arrival';
  useEffect(() => {
    if (checkout || !pending || tries >= 5) return undefined;
    const t = setTimeout(() => setTries(n => n + 1), 5000);
    return () => clearTimeout(t);
  }, [checkout, pending, tries]);
  const waiting = pending && tries < 5;

  return (
    <div className={`pay-card${inForm ? ' in-form' : ' glass'}`} ref={box} tabIndex={-1} role="status" aria-live="polite">
        {checkout ? (
          <><div className="spinner" aria-hidden="true" /><H>Complete your payment</H>
            <p>Pay in the secure Paystack window. If you use Mobile Money, approve the prompt on your phone.</p>
            <p className="muted small">Window did not open? <a href={checkout.pay_url}><u>Open the payment page</u></a></p></>
        ) : err && errKind === 'missing' ? (
          <><div className="tick bad"><Icon name="x" /></div><H>Payment not found</H><p>{err}</p>
            {!inForm && <Link className="btn btn-primary" to="/">Back to the homepage</Link>}</>
        ) : err ? (
          <><div className="tick info"><Icon name="wallet" /></div><H>We couldn't check your payment yet</H>
            <p>If you completed the payment on Paystack, your money is safe and your booking is kept. Please check again in a moment.</p>
            <p className="muted small">Reference <code>{ref}</code></p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={() => { setErr(''); setErrKind(''); setD(null); setTries(n => n + 1); }}>Check again</button>
              <a className="btn btn-ghost" href={`${BASE}/account/tours`}>My booked tours</a>
            </div></>
        ) : !d ? (
          <><div className="spinner" aria-hidden="true" /><H>Checking your payment…</H><p>Please wait a moment.</p></>
        ) : d.paid ? (
          <><div className="tick"><Icon name="check" /></div>
            <H className="pay-ok">Payment received · {d.amount}</H>
            <p>Thank you! Your tour is booked and our team will confirm it shortly.</p>
            <dl className="pay-facts">
              <div><dt>Reference</dt><dd><code>{d.reference}</code></dd></div>
              <div><dt>Paid on</dt><dd>{paidWhen(d.paid_at)}</dd></div>
              <div><dt>Paid with</dt><dd>{d.channel}</dd></div>
              <div><dt>Tour</dt><dd>{d.when}</dd></div>
              <div><dt>Property</dt><dd>{d.property}</dd></div>
              <div><dt>Booking</dt><dd>{d.ref}</dd></div>
            </dl>
            <div className="pay-actions">
              {d.receipt_url && <a className="btn btn-primary" href={d.receipt_url} target="_blank" rel="noopener"><Icon name="download" size={18} />Download receipt</a>}
              {d.whatsapp && <a className="btn btn-wa" href={d.whatsapp} target="_blank" rel="noopener noreferrer"><WaIcon />Confirm on WhatsApp</a>}
              {!inForm && <Link className="btn btn-outline" to="/properties">Browse more properties</Link>}
            </div></>
        ) : d.payment_option === 'pay_on_arrival' ? (
          <><div className="tick"><Icon name="check" /></div><H>Tour booked</H>
            <p>Your tour of <b>{d.property}</b> on <b>{d.when}</b> (ref <b>{d.ref}</b>) is booked. Please pay the booking fee of <b>{d.amount}</b> when you arrive.</p>
            <div className="pay-actions">
              {d.whatsapp && <a className="btn btn-wa" href={d.whatsapp} target="_blank" rel="noopener noreferrer"><WaIcon />Confirm on WhatsApp</a>}
              {!inForm && <Link className="btn btn-outline" to="/">Back to the homepage</Link>}
            </div></>
        ) : waiting ? (
          <><div className="spinner" aria-hidden="true" /><H>Waiting for confirmation…</H>
            <p>If you paid with Mobile Money, approve the prompt on your phone. This page updates by itself.</p></>
        ) : (
          <><div className="tick bad"><Icon name="x" /></div>
            <H>{d.attempt_status === 'pending' ? 'Payment not confirmed yet' : 'Payment not completed'}</H>
            <p>Your tour of <b>{d.property}</b> on <b>{d.when}</b> (ref <b>{d.ref}</b>) is saved, but the booking fee of <b>{d.amount}</b> {d.attempt_status === 'pending' ? 'has not been confirmed by Paystack yet. If money left your account, do not pay again: we will confirm it automatically, or contact us with the reference below.' : 'was not paid. No money was taken.'}</p>
            {d.can_pay_online && d.payment_status !== 'paid' && settings.tour_hold && <p className="muted small">We hold your time for {settings.tour_hold} minutes. After that, someone else can book it.</p>}
            {d.reference && <p className="muted small">Payment reference: <code>{d.reference}</code></p>}
            {d.mine && d.can_pay_online && <TestPayNotice />}
            {d.mine && d.can_pay_online ? <PayActions id={d.id} onLater={setD} onCheckout={setCheckout} allowLater={!d.video && settings.tour_fee_pay_arrival !== '0'} />
              : <p className="muted">Please call or WhatsApp us to finish your booking.</p>}
            {d.whatsapp && <p style={{ marginTop: 12 }}><a className="link-btn" href={d.whatsapp} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a></p>}</>
        )}
        {d && !checkout && <SafetyNotice variant="inline" />}
    </div>
  );
}

/** Retry the online payment, or switch to paying on arrival (only for bookings made in this browser). */
export function PayActions({ id, onLater, onCheckout, allowLater = true }) {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const retry = async () => {
    setBusy('pay'); setErr('');
    try { const r = await post(`tours/${id}/pay`, {}); setBusy(''); onCheckout(r); }
    catch (e) { setErr(e.message); setBusy(''); }
  };
  const later = async () => {
    setBusy('later'); setErr('');
    try { onLater(await post(`tour/${id}/pay-later`, {})); }
    catch (e) { setErr(e.message); }
    setBusy('');
  };
  return (
    <div className="pay-actions">
      <button type="button" className="btn btn-primary" onClick={retry} disabled={!!busy}><Icon name="card" size={18} />{busy === 'pay' ? 'Opening…' : 'Try paying again'}</button>
      {allowLater && <button type="button" className="btn btn-outline" onClick={later} disabled={!!busy}><Icon name="wallet" size={18} />{busy === 'later' ? 'Saving…' : 'Pay on arrival instead'}</button>}
      {err && <p className="notice err" style={{ width: '100%' }}>{err}</p>}
    </div>
  );
}

/**
 * The frame of the website popups: title bar, a side panel about the property, and the form.
 * Wide screens: side panel on the left. Phones: a sheet from the bottom with the property in one short row.
 * The form inside brings its own .pop-scroll (the part that scrolls) and .pop-foot (buttons, always visible).
 */
function PopupShell({ titleId, title, sub, onClose, className = '', property, side, children }) {
  const ref = useDialog(true, onClose);
  const p = property, img = p && (p.cover_thumb || p.cover || p.images?.[0]?.thumb || p.images?.[0]?.src);
  return (
    <div className="pop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={`pop-box ${className}`} ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="pop-head">
          <div><h2 id={titleId}>{title}</h2><p>{sub}</p></div>
          <button type="button" className="pop-close" onClick={onClose} aria-label="Close"><Icon name="x" size={20} /></button>
        </header>
        <aside className={`pop-side${p ? '' : ' no-prop'}`}>
          {p ? (
            <div className="pop-prop">
              {img && <img src={asset(img)} alt="" />}
              <div><b>{p.title}</b>{p.location && <small><Icon name="pin" size={14} />{p.location}</small>}<span>{money(p.price, p.type)}</span></div>
            </div>
          ) : (
            <div className="pop-brand"><span><Icon name="home" size={24} /></span><b>Leonards Homes</b><small>Homes to buy, rent and stay in across Ghana</small></div>
          )}
          {side}
        </aside>
        <div className="pop-body">{children}</div>
      </div>
    </div>
  );
}

export function TourModal() {
  const { tour, closeTour } = useSite();
  return tour ? <TourPopup property={tour.property} onClose={closeTour} /> : null;
}

function TourPopup({ property, onClose }) {
  const [info, setInfo] = useState(null);
  const o = useOfficial();
  const row = (label, value, extra) => <div><dt>{label}</dt><dd>{value || <i>Not chosen yet</i>}{extra && <small>{extra}</small>}</dd></div>;
  return (
    <PopupShell titleId="tour-title" title="Book a Tour" sub={info?.booked ? 'Your booking details' : "Pick a day and time. We'll confirm by phone or WhatsApp."} onClose={onClose} className="tour-box" property={property}
      side={info && <>
        <div className="pop-sum">
          <h3>Your tour</h3>
          <dl>
            {row('Date', info.day)}
            {row('Time', info.slot)}
            {row('Tour', info.type)}
            {info.fee && row('Booking fee', info.fee, !info.booked && info.pay)}
          </dl>
        </div>
        {(o.call || o.wa) && <p className="pop-safe"><Icon name="shield" size={16} /><span>We only call you from <b>{o.call || o.wa}</b>. Ignore any other number.</span></p>}
      </>}>
      <TourForm property={property} onInfo={setInfo} />
    </PopupShell>
  );
}

/* ---------- Enquiry popup: the enquiry goes to the Leonards Homes sales team (never to the owner) ---------- */
export function CompanyContact({ property, compact = false }) {
  const { settings: s } = useSite();
  const page = property ? `${location.origin}${BASE}/property/${property.id}` : '';
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(property ? `Hello Leonards Homes, I'm interested in "${property.title}" (${page}).` : 'Hello Leonards Homes, I would like to enquire about a property.')}` : null;
  if (!s.phone1 && !wa && !s.email) return null;
  return (
    <div className={`co-contact${compact ? ' compact' : ''}`}>
      <div className="co-who"><span className="co-badge"><Icon name="shield" size={16} /></span>
        <div><b>Leonards Homes sales team</b><small>Handles every viewing, question and offer for this property</small></div></div>
      <div className="co-acts">
        {s.phone1 && <a className="co-btn" href={'tel:' + s.phone1.replace(/\s/g, '')} data-track="click_phone"><Icon name="phone" size={16} /><span><small>Call</small>{s.phone1}</span></a>}
        {wa && <a className="co-btn co-wa" href={wa} target="_blank" rel="noopener noreferrer" data-track="click_whatsapp"><WaIcon /><span><small>WhatsApp</small>Chat now</span></a>}
        {s.email && <a className="co-btn" href={`mailto:${s.email}?subject=${encodeURIComponent(property ? `Enquiry: ${property.title}` : 'Property enquiry')}`}><Icon name="mail" size={16} /><span><small>Email</small>{s.email}</span></a>}
      </div>
      <p className="co-safe"><Icon name="shield" size={15} /><span><b>Only these numbers are Leonards Homes.</b> We call you only from {s.phone1 || fmtPhone(s.whatsapp)}{s.whatsapp && s.phone1 ? <> and WhatsApp only from {fmtPhone(s.whatsapp)}</> : ''}. Any other number is a scam. We never ask you to pay without first calling you from {s.phone1 || fmtPhone(s.whatsapp)} to confirm.</span></p>
    </div>
  );
}

export function EnquiryModal() {
  const { enquiry, closeEnquiry } = useSite();
  if (!enquiry) return null;
  const p = enquiry.property;
  return (
    <PopupShell titleId="enq-title" title="Make an enquiry" sub="Send your question and our sales team will get back to you quickly." onClose={closeEnquiry} className="enq-box" property={p}
      side={<CompanyContact property={p} compact />}>
      <EnquiryForm property={p} heading="" compact id="enquiry-popup" onClose={closeEnquiry} after={<div className="pop-phone-only"><CompanyContact property={p} compact /></div>} />
    </PopupShell>
  );
}

/* ---------- Lightbox ---------- */
export function Lightbox() {
  const { lightbox, closeLightbox } = useSite();
  const [i, setI] = useState(0);
  const ref = useDialog(!!lightbox, closeLightbox);
  useEffect(() => { if (lightbox) setI(lightbox.index || 0); }, [lightbox]);
  useEffect(() => {
    if (!lightbox) return;
    const k = e => { if (e.key === 'ArrowRight') setI(x => (x + 1) % lightbox.images.length); if (e.key === 'ArrowLeft') setI(x => (x - 1 + lightbox.images.length) % lightbox.images.length); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [lightbox]);
  if (!lightbox) return null;
  const imgs = lightbox.images, cur = imgs[i] || imgs[0];
  return (
    <div className="lightbox" ref={ref} role="dialog" aria-modal="true" aria-label="Photo viewer" onMouseDown={e => e.target === e.currentTarget && closeLightbox()}>
      <button type="button" className="lb-close" onClick={closeLightbox} aria-label="Close">×</button>
      {imgs.length > 1 && <button type="button" className="lb-nav lb-prev" aria-label="Previous photo" onClick={() => setI((i - 1 + imgs.length) % imgs.length)}><Icon name="left" /></button>}
      <img src={asset(cur.src)} alt={cur.alt || ''} />
      {imgs.length > 1 && <button type="button" className="lb-nav lb-next" aria-label="Next photo" onClick={() => setI((i + 1) % imgs.length)}><Icon name="right" /></button>}
      {imgs.length > 1 && <span className="lb-count">{i + 1} / {imgs.length}</span>}
    </div>
  );
}

/* Google Map that only loads when scrolled near (saves data + no third-party request up front). */
export function MapEmbed({ query, title = 'Map' }) {
  const [show, setShow] = useState(false);
  const [el, setEl] = useState(null);
  useEffect(() => {
    if (!el) return;
    const io = new IntersectionObserver(e => { if (e[0].isIntersecting) { setShow(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el); return () => io.disconnect();
  }, [el]);
  return (
    <div className="map" ref={setEl}>
      {show ? <iframe loading="lazy" title={title} referrerPolicy="no-referrer-when-downgrade" src={`https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`} />
        : <div className="map-ph"><Icon name="map" size={32} /><span>{query}</span></div>}
    </div>
  );
}
