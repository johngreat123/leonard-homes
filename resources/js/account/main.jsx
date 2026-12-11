/* Member dashboard (Phase 3): accounts for owners, agents and developers who advertise property for free. */
import '../../css/admin.css';
import { StrictMode, createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BASE, asset, del, fmtDate, get, money, post, put, setCsrf, TYPE_LABEL, ago, upload } from '../shared/api';
import { openPaystack, paymentResult } from '../shared/paystack';
import { createRealtime } from '../shared/realtime';
import { Icon } from '../shared/icons';
import { Empty, Fld, LivePill, PhotoManager, ToastProvider, confirmDialog, ding, useToast } from '../shared/ui';
import { ThemeToggle } from '../shared/theme';
import PromoPopup from '../shared/Promo';
import ErrorBoundary from '../shared/ErrorBoundary';
import Captcha, { resetCaptcha } from '../shared/Captcha';

const TIc = ({ n }) => <Icon name={n} size={17} />;

const LOGO = 'https://leonardshomes.com/wp-content/uploads/2022/01/leonards-homes.png';
const Me = createContext(null);
const useMe = () => useContext(Me);
const CATEGORIES = ['House', 'Townhouse', 'Apartment', 'Studio', 'Land', 'Commercial', 'Hostel'];
const REVIEW = { draft: 'Draft', pending: 'Pending review', approved: 'Live', rejected: 'Rejected', changes_requested: 'Changes requested' };

/* ---------------- Auth screens ---------------- */
function AuthShell({ title, sub, children, wide }) {
  return (
    <div className="auth">
      <div className="auth-theme"><ThemeToggle Icon={TIc} /></div>
      <span className="blob b1" /><span className="blob b2" />
      <div className={`auth-card${wide ? ' wide' : ''}`}>
        <a href={BASE + '/'} className="logo" aria-label="Back to the website"><img src={LOGO} alt="Leonards Homes" /></a>
        <h1>{title}</h1><p className="sub">{sub}</p>
        {children}
      </div>
    </div>
  );
}

function Login() {
  const { setMember } = useMe();
  const nav = useNavigate();
  const [q] = useSearchParams();
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setErr(''); setBusy(true);
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try { const r = await post('account/login', f); setMember(r.member); nav(q.get('next') || '/', { replace: true }); }
    catch (ex) { setErr(ex.message); setBusy(false); }
  };
  return (
    <AuthShell title="Member login" sub={q.get('next') === '/post' ? 'Log in or create a free account to advertise your property.' : 'Manage your listings, enquiries and tour requests.'}>
      <form onSubmit={submit}>
        <label htmlFor="em">Email</label><input id="em" name="email" type="email" required autoComplete="username" />
        <label htmlFor="pw">Password</label><input id="pw" name="password" type="password" required autoComplete="current-password" />
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Log in'}</button>
        <p className="err" role="alert">{err}</p>
      </form>
      <div className="links"><Link to={`/register${q.get('next') ? '?next=' + q.get('next') : ''}`}>Create a free account</Link><Link to="/forgot">Forgot password?</Link></div>
    </AuthShell>
  );
}

function Register() {
  const { setMember } = useMe();
  const nav = useNavigate();
  const [q] = useSearchParams();
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setErr(''); setBusy(true);
    const f = Object.fromEntries(new FormData(e.currentTarget));
    f.terms = f.terms ? 1 : 0;
    try { const r = await post('account/register', f); setMember(r.member); nav(q.get('next') || '/post', { replace: true }); }
    catch (ex) { setErr(ex.message); setBusy(false); resetCaptcha(); }
  };
  return (
    <AuthShell title={q.get('next') === '/tours' ? 'Create your free account' : 'Advertise your property for free'}
      sub={q.get('next') === '/tours' ? 'Track your property tours, payments and any time changes in one place.' : 'Create your member account. It takes a minute.'} wide>
      <form onSubmit={submit}>
        <div className="form-grid">
          <div><label htmlFor="rn">Full name</label><input id="rn" name="name" required maxLength={120} autoComplete="name" /></div>
          <div><label htmlFor="rp">Phone / WhatsApp</label><input id="rp" name="phone" type="tel" required maxLength={30} autoComplete="tel" /></div>
          <div><label htmlFor="re">Email</label><input id="re" name="email" type="email" required maxLength={150} autoComplete="email" /></div>
          <div><label htmlFor="rt">I am a</label><select id="rt" name="type" defaultValue={q.get('next') === '/tours' ? 'buyer' : 'owner'}><option value="buyer">Buyer / tenant</option><option value="owner">Property owner</option><option value="agent">Agent</option><option value="developer">Developer</option></select></div>
          <div className="full"><label htmlFor="rw">Password</label><input id="rw" name="password" type="password" required minLength={10} autoComplete="new-password" aria-describedby="pwh" />
            <small id="pwh" className="muted">At least 10 characters, with letters and numbers.</small></div>
        </div>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', textTransform: 'none', fontWeight: 500 }}>
          <input type="checkbox" name="terms" required style={{ width: 20, minHeight: 20, marginTop: 2 }} />
          <span>I agree to the <a href={BASE + '/terms'} target="_blank" rel="noopener">Terms of Use</a> and <a href={BASE + '/privacy'} target="_blank" rel="noopener">Privacy Policy</a>, and I confirm I own or am authorised to list the properties I post.</span>
        </label>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" style={{ position: 'absolute', left: -9999 }} aria-hidden="true" />
        <Captcha />
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        <p className="err" role="alert">{err}</p>
      </form>
      <div className="links"><Link to="/login">I already have an account</Link></div>
    </AuthShell>
  );
}

function Forgot() {
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const submit = async e => {
    e.preventDefault(); setErr('');
    try { const r = await post('account/forgot', Object.fromEntries(new FormData(e.currentTarget))); setMsg(r.message); } catch (ex) { setErr(ex.message); }
  };
  return (
    <AuthShell title="Forgot your password?" sub="Enter your email and we'll send a reset link that expires in 60 minutes.">
      {msg ? <p className="ok-msg" role="status">{msg}</p> : (
        <form onSubmit={submit}>
          <label htmlFor="fe">Email</label><input id="fe" name="email" type="email" required />
          <button className="btn btn-primary">Send reset link</button>
          <p className="err" role="alert">{err}</p>
        </form>
      )}
      <div className="links"><Link to="/login">Back to login</Link></div>
    </AuthShell>
  );
}

function Reset() {
  const [q] = useSearchParams();
  const [done, setDone] = useState(false); const [err, setErr] = useState('');
  const submit = async e => {
    e.preventDefault(); setErr('');
    const f = Object.fromEntries(new FormData(e.currentTarget));
    if (f.password !== f.confirm) return setErr('The passwords do not match.');
    try { await post('account/reset', { token: q.get('token'), password: f.password }); setDone(true); } catch (ex) { setErr(ex.message); }
  };
  return (
    <AuthShell title="Choose a new password" sub="Use at least 10 characters with letters and numbers.">
      {done ? <><p className="ok-msg">Your password was changed.</p><Link className="btn btn-primary" to="/login">Log in</Link></> : (
        <form onSubmit={submit}>
          <label htmlFor="np">New password</label><input id="np" name="password" type="password" required minLength={10} autoComplete="new-password" />
          <label htmlFor="cp">Confirm password</label><input id="cp" name="confirm" type="password" required minLength={10} autoComplete="new-password" />
          <button className="btn btn-primary">Save password</button>
          <p className="err" role="alert">{err}</p>
        </form>
      )}
    </AuthShell>
  );
}

/* ---------------- Dashboard shell ---------------- */
const NAV = [
  ['', [['/', 'Overview', 'city'], ['/notifications', 'Notifications', 'bell']]],
  ['My properties', [['/listings', 'My listings', 'home'], ['/inbox', 'Listing activity', 'eye']]],
  ['Visits', [['/tours', 'My booked tours', 'calendar']]],
  ['Account', [['/profile', 'Profile', 'user']]],
];
const TYPE_NAME = { owner: 'Property owner', agent: 'Agent', developer: 'Developer', buyer: 'Buyer / tenant' };

function Shell({ children, title, crumb }) {
  const { member, logout, status, counts } = useMe();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const badge = { '/inbox': counts.inbox, '/tours': counts.tours, '/notifications': counts.notes };
  return (
    <div className="app">
      <aside className={`side${open ? ' open' : ''}`} aria-label="Member menu">
        <div className="brand"><span><img src={LOGO} alt="" /></span><b>Leonards Homes<small>MY ACCOUNT</small></b></div>
        <div className="side-me">
          <span className="side-av" aria-hidden="true">{(member.name || 'M').trim()[0].toUpperCase()}</span>
          <div><b>{member.name}</b><small>{TYPE_NAME[member.type] || member.type}{member.verified ? ' · verified' : ''}</small></div>
        </div>
        <NavLink to="/post" className="side-cta"><Icon name="plus" size={18} />Post a property</NavLink>
        <nav>
          {NAV.map(([group, items]) => [
            group && <div className="label" key={'g' + group}>{group}</div>,
            ...items.map(([to, label, ic]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <Icon name={ic} className="i" /><span>{label}</span>
                {badge[to] > 0 && <em className="count">{badge[to]}</em>}
              </NavLink>
            )),
          ])}
        </nav>
        <div className="foot"><button className="btn btn-ghost btn-sm side-out" onClick={logout}><Icon name="arrow" size={15} />Log out</button></div>
      </aside>
      <div className={`scrim${open ? ' open' : ''}`} onClick={() => setOpen(false)} />
      <main className="main">
        <div className="topbar">
          <button className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setOpen(true)}><svg className="i" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" /></svg></button>
          <div><h1>{title}</h1><div className="crumb">{crumb}</div></div>
          <div className="grow" />
          <LivePill status={status} />
          <Bell />
          <ThemeToggle Icon={TIc} />
          <div className="avatar" aria-hidden="true">{(member.name || 'M')[0].toUpperCase()}</div>
        </div>
        <section className="view" key={loc.pathname}><ErrorBoundary>{children}</ErrorBoundary></section>
      </main>
    </div>
  );
}

/* ---------------- Official numbers (anti-scam), from Site Settings ---------------- */
let officialReq = null;
const fmtPhone = v => { const d = String(v || '').replace(/\D/g, ''); return /^233\d{9}$/.test(d) ? `+233 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : String(v || ''); };
function ScamNote() {
  const [o, setO] = useState(null);
  useEffect(() => {
    officialReq ??= get('site', { keepCsrf: true }).then(r => ({ call: r.settings?.phone1 || '', wa: r.settings?.whatsapp ? fmtPhone(r.settings.whatsapp) : '' })).catch(() => null);
    let on = true; officialReq.then(v => on && setO(v)); return () => { on = false; };
  }, []);
  if (!o || (!o.call && !o.wa)) return null;
  const main = o.call || o.wa;
  return (
    <div className="scam-note" role="note">
      <span><Icon name="shield" /></span>
      <div><b>Stay safe from scams.</b> Leonards Homes only calls you from <b>{main}</b>{o.call && o.wa ? <> and only uses WhatsApp <b>{o.wa}</b></> : ''}. Any other number claiming to be us is a scam.
        We will never ask you to pay anything (fees, deposits, rent or "listing charges") without first calling you from <b>{main}</b> to confirm.</div>
    </div>
  );
}

/* ---------------- Overview ---------------- */
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const STATUS_CHIP = { approved: ['Live', 'ok'], pending: ['In review', 'warn'], draft: ['Draft', ''], rejected: ['Not approved', 'bad'], changes_requested: ['Needs changes', 'warn'] };

/* ---------- Shared controls for the member area ---------- */
function SearchField({ value, onChange, placeholder = 'Search…', label }) {
  return (
    <label className="m-search">
      <Icon name="search" size={17} />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label || placeholder} />
      {value && <button type="button" className="m-clear" aria-label="Clear search" onClick={() => onChange('')}><Icon name="x" size={14} /></button>}
    </label>
  );
}
function SelectField({ value, onChange, label, children }) {
  return <label className="m-select"><select value={value} onChange={e => onChange(e.target.value)} aria-label={label}>{children}</select><Icon name="down" size={15} /></label>;
}

function OwnerListingCard({ l, full = false, onChange }) {
  const toast = useToast();
  const rentLike = l.type === 'rent' || l.type === 'airbnb';
  const live = l.review_status === 'approved';
  const [label, cls] = live && l.status !== 'available' ? [l.status === 'rented' ? 'Rented' : 'Sold', ''] : (STATUS_CHIP[l.review_status] || [l.review_status, '']);
  const setStatus = async status => { try { await post(`account/listings/${l.id}/status`, { status }); toast(`Marked as ${status}`); onChange?.(); } catch (e) { toast(e.message, 'err'); } };
  const remove = async () => { if (!(await confirmDialog({ title: 'Delete this listing?', message: `"${l.title}" and its photos will be removed from your account and the website. This cannot be undone.`, confirmLabel: 'Delete listing', danger: true }))) return; try { await del(`account/listings/${l.id}`); toast('Listing deleted'); onChange?.(); } catch (e) { toast(e.message, 'err'); } };
  return (
    <article className={`ol-card${live && l.status !== 'available' ? ' closed' : ''}`}>
      <Link to={`/listings/${l.id}/edit`} className="ol-img" aria-label={`Edit ${l.title}`}>
        {l.cover_thumb ? <img src={l.cover_thumb} alt="" loading="lazy" /> : <span className="ol-ph"><Icon name="camera" /><small>Add photos</small></span>}
        <span className={`ol-chip ${cls}`}>{label}</span>
        {l.photo_count > 0 && <span className="ol-count"><Icon name="camera" size={12} />{l.photo_count}</span>}
      </Link>
      <div className="ol-body">
        <span className="ol-type">{TYPE_LABEL[l.type] || l.type}{l.category ? ` · ${l.category}` : ''}</span>
        <h3 title={l.title}>{l.title}</h3>
        <p className="ol-meta"><Icon name="pin" size={13} />{l.location || 'No location yet'}</p>
        <p className="ol-price">{money(l.price, l.type)}</p>
        <div className="ol-stats">
          <span title="Views on the website"><Icon name="eye" size={14} /><b>{Number(l.views || 0).toLocaleString()}</b> views</span>
          <span title="Enquiries (handled by our sales team)"><Icon name="mail" size={14} /><b>{l.enquiries}</b></span>
          <span title="Viewing requests"><Icon name="calendar" size={14} /><b>{l.tours}</b></span>
        </div>
        {live && <p className="ol-handler"><Icon name="user" size={13} />{l.handler ? <>Handled by <b>{l.handler}</b>, Leonards Homes</> : 'A Leonards Homes agent will be assigned'}</p>}
        {full && l.review_reason && ['rejected', 'changes_requested'].includes(l.review_status) && <p className="ol-reason"><Icon name="tool" size={14} />{l.review_reason}</p>}
        <div className="ol-acts">
          <Link to={`/listings/${l.id}/edit`} className="btn btn-outline btn-sm">{l.review_status === 'draft' ? 'Continue' : 'Edit'}</Link>
          {live && l.status !== 'hidden' && <a className="btn btn-ghost btn-sm" href={`${BASE}/property/${l.id}`} target="_blank" rel="noopener">View live</a>}
          {full && live && l.status === 'available' && <button className="btn btn-ok btn-sm" onClick={() => setStatus(rentLike ? 'rented' : 'sold')}>Mark {rentLike ? 'rented' : 'sold'}</button>}
          {full && live && ['sold', 'rented'].includes(l.status) && <button className="btn btn-ghost btn-sm" onClick={() => setStatus('available')}>Mark available</button>}
          {full && <button className="icon-btn del ol-del" onClick={remove} aria-label={`Delete ${l.title}`} title="Delete"><Icon name="trash" size={16} /></button>}
        </div>
      </div>
    </article>
  );
}

function Overview() {
  const { reloadKey, member } = useMe();
  const [d, setD] = useState(null);
  const [notes, setNotes] = useState(null);
  const [td, reloadTours] = useTours();
  const { read } = useNoteActions(setNotes);
  useEffect(() => {
    Promise.all([get('account/listings'), get('account/inbox')]).then(([l, i]) => setD({ l: l.rows, i }));
    get('account/notifications?limit=5').then(r => setNotes(r.rows)).catch(() => setNotes([]));
  }, [reloadKey]);
  if (!d) return <div className="card panel empty">Loading…</div>;
  const tours = td?.rows.filter(t => t.upcoming).sort((a, b) => (a.tour_date + a.time_slot).localeCompare(b.tour_date + b.time_slot));
  const first = (member.name || '').trim().split(' ')[0];

  // Buyers / tenants without listings: tours first, no empty owner panels
  if (member.type === 'buyer' && !d.l.length) return (
    <>
      <div className="welcome">
        <div><span className="w-eyebrow">{greet()}</span><h2>{first}, welcome to your account</h2><p>Track the property tours you book, payments and any time changes.</p></div>
        <div className="w-acts"><a className="btn btn-light" href={`${BASE}/properties`}><Icon name="search" size={17} />Find a property</a></div>
      </div>
      <div className="card panel">
        <div className="panel-head"><div><h2>Your upcoming tours</h2><p>{tours?.length ? `${tours.length} tour${tours.length === 1 ? '' : 's'} booked` : 'Nothing booked yet'}</p></div><Link to="/tours" className="btn btn-outline btn-sm">All my tours</Link></div>
        {tours?.length ? <div className="tour-list">{tours.slice(0, 3).map(t => <TourCard key={t.id} t={t} onChange={reloadTours} />)}</div>
          : <Empty icon="calendar">Open any property on the website and press <b>Book a Tour</b>. <a href={`${BASE}/properties`}><u>Browse properties</u></a></Empty>}
      </div>
      <div className="note info"><Icon name="home" className="i" /><div>Have a property to sell or rent? <Link to="/post"><u>Advertise it for free</u></Link>: our sales team handles the buyers for you.</div></div>
    </>
  );

  const L = d.l;
  const live = L.filter(x => x.review_status === 'approved' && x.status === 'available').length;
  const pending = L.filter(x => x.review_status === 'pending').length;
  const drafts = L.filter(x => x.review_status === 'draft').length;
  const action = L.filter(x => ['rejected', 'changes_requested'].includes(x.review_status));
  const summary = L.length
    ? [live && `${live} live`, pending && `${pending} in review`, drafts && `${drafts} draft${drafts === 1 ? '' : 's'}`, action.length && `${action.length} need${action.length === 1 ? 's' : ''} changes`].filter(Boolean).join(' · ')
    : 'Post your first property: it is free and takes about 5 minutes.';
  // Getting started: shown until the first listing is live
  const steps = [
    ['Create your account', true],
    ['Add your property details', L.length > 0],
    ['Add at least 3 photos', L.some(x => (x.photo_count || 0) >= 3)],
    ['Send it for review', L.some(x => ['pending', 'approved'].includes(x.review_status))],
    ['Go live on the website', L.some(x => x.review_status === 'approved')],
  ];
  const doneN = steps.filter(s => s[1]).length;
  const interest = d.i.rows.filter(r => r.views + r.enquiries + r.tours > 0).sort((a, b) => b.views - a.views).slice(0, 5);
  const maxViews = Math.max(1, ...interest.map(r => +r.views || 0));

  return (
    <>
      <div className="welcome">
        <div>
          <span className="w-eyebrow">{greet()}</span>
          <h2>Welcome back, {first}</h2>
          <p>{summary}</p>
        </div>
        <div className="w-acts">
          <Link to="/post" className="btn btn-light"><Icon name="plus" size={17} />Post a property</Link>
          {L.length > 0 && <Link to="/listings" className="btn btn-glass">My listings</Link>}
        </div>
      </div>

      {action.map(l => <div key={l.id} className="note warn"><Icon name="tool" className="i" /><div><b>"{l.title}" {l.review_status === 'rejected' ? 'was not approved' : 'needs changes'}.</b> {l.review_reason} <Link to={`/listings/${l.id}/edit`}><u>Edit listing</u></Link></div></div>)}

      {doneN < steps.length && (
        <div className="card panel start">
          <div className="panel-head"><div><h2>Get your property live</h2><p>{doneN} of {steps.length} steps done</p></div>
            <Link to={L.length ? `/listings/${L[0].id}/edit` : '/post'} className="btn btn-primary btn-sm">{L.length ? 'Continue' : 'Start now'}</Link></div>
          <div className="start-bar" aria-hidden="true"><i style={{ width: `${doneN / steps.length * 100}%` }} /></div>
          <ol className="start-steps">{steps.map(([s, ok]) => <li key={s} className={ok ? 'ok' : ''}><span>{ok ? <Icon name="check" size={14} /> : null}</span>{s}</li>)}</ol>
        </div>
      )}

      <div className="kpis o-kpis">
        <div className="card kpi k1"><div className="ic"><Icon name="home" /></div><b>{live}</b><span>Live listings</span></div>
        <div className="card kpi k2"><div className="ic"><Icon name="eye" /></div><b>{Number(d.i.views || 0).toLocaleString()}</b><span>Views on the website</span></div>
        <div className="card kpi k3"><div className="ic"><Icon name="mail" /></div><b>{d.i.enquiries}</b><span>Enquiries</span></div>
        <div className="card kpi k4"><div className="ic"><Icon name="calendar" /></div><b>{d.i.tours}</b><span>Viewing requests</span></div>
      </div>

      <div className="o-grid">
        <div className="card panel">
          <div className="panel-head"><div><h2>Your properties</h2><p>Only approved listings appear on the website</p></div><Link to="/listings" className="btn btn-ghost btn-sm">See all</Link></div>
          {L.length ? <div className="ol-grid">{L.slice(0, 4).map(l => <OwnerListingCard key={l.id} l={l} />)}</div>
            : <div className="o-empty"><span><Icon name="home" /></span><h3>No properties yet</h3><p className="muted">Advertise your home, land or Airbnb for free. Our sales team finds buyers and tenants for you.</p><Link to="/post" className="btn btn-primary"><Icon name="plus" size={16} />Post your first property</Link></div>}
        </div>

        <div className="o-side">
          <div className="card panel">
            <div className="panel-head"><div><h2>Interest</h2><p>Views per listing</p></div><Link to="/inbox" className="btn btn-ghost btn-sm">Details</Link></div>
            {interest.length ? (
              <ul className="o-bars">{interest.map(r => (
                <li key={r.id}>
                  <div className="ob-top"><span title={r.title}>{r.title}</span><b>{Number(r.views || 0).toLocaleString()}</b></div>
                  <div className="ob-track"><i style={{ width: `${(+r.views || 0) / maxViews * 100}%` }} /></div>
                  <small className="muted">{r.enquiries} enquir{r.enquiries === 1 ? 'y' : 'ies'} · {r.tours} viewing{r.tours === 1 ? '' : 's'}{r.last ? ` · last ${ago(r.last)}` : ''}</small>
                </li>
              ))}</ul>
            ) : <p className="muted small">No activity yet. Views and interest appear here once a listing is live.</p>}
          </div>

          <div className="card panel">
            <div className="panel-head"><div><h2>Latest updates</h2></div><Link to="/notifications" className="btn btn-ghost btn-sm">All</Link></div>
            {!notes ? <p className="muted small">Loading…</p> : notes.length
              ? <div className="o-notes">{notes.map(n => <NoteItem key={n.id} n={n} onRead={read} compact />)}</div>
              : <p className="muted small">No updates yet.</p>}
          </div>
        </div>
      </div>

      {tours?.length > 0 && (
        <div className="card panel">
          <div className="panel-head"><div><h2>Your upcoming tours</h2><p>{tours.length} tour{tours.length === 1 ? '' : 's'} booked</p></div><Link to="/tours" className="btn btn-outline btn-sm">All my tours</Link></div>
          <div className="tour-list">{tours.slice(0, 2).map(t => <TourCard key={t.id} t={t} onChange={reloadTours} />)}</div>
        </div>
      )}

      <div className="o-trust">
        <span><Icon name="shield" /></span>
        <div><b>How it works:</b> buyers and tenants who are interested send their details to your property handler at Leonards Homes, never to you. Your handler arranges viewings, negotiates and contacts you when there is a serious offer or anything to agree.</div>
      </div>
      <ScamNote />
    </>
  );
}
/* ---------------- Listings ---------------- */
function Listings() {
  const { reloadKey } = useMe();
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const load = () => get('account/listings').then(r => setRows(r.rows));
  useEffect(() => { load(); }, [reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows) return <div className="card panel empty">Loading…</div>;
  const tabs = [['all', 'All'], ['approved', 'Live'], ['pending', 'In review'], ['action', 'Needs changes'], ['draft', 'Drafts'], ['closed', 'Sold / rented']];
  const f = { all: () => true, approved: l => l.review_status === 'approved' && l.status === 'available', pending: l => l.review_status === 'pending', action: l => ['rejected', 'changes_requested'].includes(l.review_status), draft: l => l.review_status === 'draft', closed: l => ['sold', 'rented'].includes(l.status) };
  const s = q.trim().toLowerCase();
  const list = rows.filter(f[tab]).filter(l => !s || `${l.title} ${l.location} ${l.category}`.toLowerCase().includes(s));
  return (
    <>
      <div className="card m-toolbar">
        <div className="m-tb-title"><h2>My listings</h2><p>{rows.length} propert{rows.length === 1 ? 'y' : 'ies'} · only approved listings appear on the website</p></div>
        <div className="m-tb-row">
          <div className="tabs scroll" role="tablist">{tabs.map(([k, label]) => {
            const n = rows.filter(f[k]).length;
            return <button key={k} className="tab" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}<span className="n">{n}</span></button>;
          })}</div>
          <SearchField value={q} onChange={setQ} placeholder="Search your listings…" />
          <Link to="/post" className="btn btn-primary"><Icon name="plus" size={16} />Post a property</Link>
        </div>
      </div>
      {list.length ? <div className="ol-grid wide">{list.map(l => <OwnerListingCard key={l.id} l={l} full onChange={load} />)}</div>
        : <div className="card panel"><div className="o-empty"><span><Icon name="home" /></span><h3>{rows.length ? 'Nothing here' : 'No properties yet'}</h3>
          <p className="muted">{rows.length ? 'Try another tab or clear the search.' : 'Advertise your home, land or Airbnb for free. Our sales team finds buyers and tenants for you.'}</p>
          {!rows.length && <Link to="/post" className="btn btn-primary"><Icon name="plus" size={16} />Post your first property</Link>}</div></div>}
    </>
  );
}

/* ---------------- Post / edit wizard ---------------- */
const STEPS = ['Details', 'Location', 'Price', 'Photos', 'Review'];
const DRAFT_KEY = 'lh_post_draft';
function Wizard() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [d, setD] = useState(() => { if (id) return null; try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) || { type: 'sale' }; } catch (e) { return { type: 'sale' }; } });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!id) return;
    get(`account/listings/${id}`).then(r => { setD({ ...r, features: (r.features || []).join('\n') }); setStep(Math.min(5, Math.max(1, +r.wizard_step || 1))); }).catch(e => { toast(e.message, 'err'); nav('/listings'); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!id && d) try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch (e) { /* ignore */ } }, [d, id]);

  if (!d) return <div className="card panel empty">Loading…</div>;
  const set = (k, v) => setD(x => ({ ...x, [k]: v }));
  const fields = ['title', 'type', 'category', 'beds', 'baths', 'size', 'furnishing', 'description', 'features', 'location', 'map_query', 'price', 'youtube'];
  const payload = s => ({ ...Object.fromEntries(fields.map(k => [k, d[k] ?? ''])), wizard_step: s });

  const validate = s => {
    if (s === 1 && !String(d.title || '').trim()) return 'Please enter a title.';
    if (s === 1 && String(d.description || '').trim().length < 30) return 'Please describe the property (at least 30 characters).';
    if (s === 2 && !String(d.location || '').trim()) return 'Please enter the location.';
    if (s === 3 && d.price !== '' && d.price != null && (isNaN(+d.price) || +d.price < 0)) return 'Please enter a valid price, or leave it empty for "on request".';
    if (s === 4 && !(d.images || []).length) return 'Please add at least one photo.';
    return '';
  };

  const goTo = async next => {
    setErr('');
    if (next > step) { const v = validate(step); if (v) return setErr(v); }
    setBusy(true);
    try {
      let r;
      if (!d.id) {   // first save creates the draft (needed before photos)
        r = await post('account/listings', payload(Math.max(next, 2)));
        localStorage.removeItem(DRAFT_KEY);
        nav(`/listings/${r.id}/edit`, { replace: true });
      } else {
        r = await put(`account/listings/${d.id}`, payload(Math.max(next, +d.wizard_step || 1)));
        if (r.note) toast(r.note, 'ok', { ms: 6000 });
      }
      setD(x => ({ ...x, ...r, features: Array.isArray(r.features) ? r.features.join('\n') : x.features }));
      setStep(next);
      scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const submit = async () => {
    setErr('');
    for (let s = 1; s <= 4; s++) { const v = validate(s); if (v) { setStep(s); return setErr(v); } }
    setBusy(true);
    try {
      await put(`account/listings/${d.id}`, payload(5));
      await post(`account/listings/${d.id}/submit`);
      toast('Submitted! We will review your listing shortly.', 'ok', { ms: 6000 });
      nav('/listings');
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const canSubmit = ['draft', 'rejected', 'changes_requested'].includes(d.review_status || 'draft');

  return (
    <div className="card panel" style={{ maxWidth: 920 }}>
      {d.review_reason && ['rejected', 'changes_requested'].includes(d.review_status) && <div className="note">Reviewer's note: {d.review_reason}</div>}
      {d.review_status === 'approved' && <div className="note info">This listing is live. Saving changes sends it back for a quick review.</div>}
      <div className="wizard-steps" role="list" aria-label={`Step ${step} of 5`}>
        {STEPS.map((s, i) => (
          <button type="button" role="listitem" key={s} className={`wstep${i + 1 < step ? ' done' : ''}${i + 1 === step ? ' cur' : ''}`} aria-current={i + 1 === step ? 'step' : undefined}
            disabled={!d.id || busy} onClick={() => goTo(i + 1)}><i />{i + 1}. {s}</button>
        ))}
      </div>
      <div className="progress-label muted small" aria-live="polite" style={{ marginBottom: 14 }}>Step {step} of 5 · {d.id ? 'Draft saved' : 'Not saved yet'}</div>

      {step === 1 && (
        <div className="form-grid">
          <Fld label="Title" full hint="e.g. 3-bedroom house with garden in East Legon"><input value={d.title || ''} onChange={e => set('title', e.target.value)} maxLength={200} required /></Fld>
          <Fld label="Listing type"><select value={d.type || 'sale'} onChange={e => set('type', e.target.value)}>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Fld>
          <Fld label="Property type"><select value={d.category || ''} onChange={e => set('category', e.target.value)}><option value="">Choose…</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></Fld>
          <Fld label="Bedrooms"><input value={d.beds || ''} onChange={e => set('beds', e.target.value)} maxLength={10} inputMode="decimal" /></Fld>
          <Fld label="Bathrooms"><input value={d.baths || ''} onChange={e => set('baths', e.target.value)} maxLength={10} inputMode="decimal" /></Fld>
          <Fld label="Size" hint="e.g. 250 sqm or 1 plot"><input value={d.size || ''} onChange={e => set('size', e.target.value)} maxLength={60} /></Fld>
          <Fld label="Furnishing"><select value={d.furnishing || ''} onChange={e => set('furnishing', e.target.value)}><option value="">Not specified</option><option>Furnished</option><option>Semi-furnished</option><option>Unfurnished</option></select></Fld>
          <Fld label="Description" full><textarea value={d.description || ''} onChange={e => set('description', e.target.value)} maxLength={5000} rows={6} /></Fld>
          <Fld label="Features (one per line)" full hint="e.g. Swimming pool, 24/7 security, Borehole"><textarea value={d.features || ''} onChange={e => set('features', e.target.value)} rows={4} /></Fld>
        </div>
      )}
      {step === 2 && (
        <div className="form-grid">
          <Fld label="Location (area, city)" full hint="Shown on the listing, e.g. East Legon, Accra"><input value={d.location || ''} onChange={e => set('location', e.target.value)} maxLength={200} /></Fld>
          <Fld label="Map address (optional)" full hint="Street or landmark for the map. Leave empty to use the location above."><input value={d.map_query || ''} onChange={e => set('map_query', e.target.value)} maxLength={255} /></Fld>
          {(d.map_query || d.location) && <div className="full" style={{ borderRadius: 14, overflow: 'hidden' }}><iframe title="Map preview" loading="lazy" style={{ width: '100%', height: 260, border: 0 }} src={`https://www.google.com/maps?q=${encodeURIComponent(d.map_query || d.location)}&output=embed`} /></div>}
        </div>
      )}
      {step === 3 && (
        <div className="form-grid">
          <Fld label={`Price in GHS${d.type === 'rent' ? ' (per month)' : d.type === 'airbnb' ? ' (per night)' : ''}`} hint="Leave empty to show 'Price on request'.">
            <input value={d.price ?? ''} onChange={e => set('price', e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" />
          </Fld>
          <div className="fld"><span>Preview</span><b style={{ fontSize: '1.4rem' }}>{money(d.price === '' ? null : d.price, d.type)}</b></div>
        </div>
      )}
      {step === 4 && d.id && <>
        <PhotoManager base={`account/listings/${d.id}/photos`} images={d.images || []} onChange={images => set('images', images)} />
        <ListingVideo value={d.youtube} onChange={v => set('youtube', v)} hasVideo={!!d.video} />
      </>}
      {step === 5 && (
        <div>
          <div className="review-list">
            {[['Title', d.title], ['Type', `${TYPE_LABEL[d.type]}${d.category ? ' · ' + d.category : ''}`], ['Location', d.location], ['Price', money(d.price === '' ? null : d.price, d.type)],
              ['Bedrooms / baths', `${d.beds || '–'} / ${d.baths || '–'}`], ['Size', d.size || '–'], ['Furnishing', d.furnishing || '–'], ['Photos', `${(d.images || []).length}`]]
              .map(([k, v]) => <div key={k}><small>{k}</small>{v || '–'}</div>)}
          </div>
          <p style={{ margin: '14px 0', whiteSpace: 'pre-line' }}>{d.description}</p>
          {(d.images || []).length > 0 && <div className="photos">{d.images.map(i => <div key={i.id} className={`photo${i.is_cover ? ' cover' : ''}`}><img src={i.thumb} alt="" />{i.is_cover && <span className="badge">Cover</span>}</div>)}</div>}
          <div className="note info" style={{ marginTop: 16 }}>By submitting you confirm the information is accurate and you own the property or are authorised to list it. Our team reviews every listing before it goes live.</div>
        </div>
      )}

      {err && <p className="note bad" role="alert" style={{ marginTop: 14 }}>{err}</p>}
      <div className="modal-actions">
        {step > 1 && <button className="btn btn-ghost" onClick={() => goTo(step - 1)} disabled={busy}>Back</button>}
        {step < 5 && <button className="btn btn-primary" onClick={() => goTo(step + 1)} disabled={busy}>{busy ? 'Saving…' : step === 1 && !d.id ? 'Save draft & continue' : 'Save & continue'}</button>}
        {step === 5 && canSubmit && <button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? 'Submitting…' : 'Submit for review'}</button>}
        {step === 5 && !canSubmit && <button className="btn btn-primary" onClick={() => goTo(5).then(() => nav('/listings'))} disabled={busy}>Save changes</button>}
      </div>
    </div>
  );
}

/* ---------------- Video: a YouTube link (optional). Photos are also turned into a video automatically. ---------------- */
const ytId = v => { const s = String(v || '').trim(); if (/^[\w-]{11}$/.test(s)) return s; const m = s.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/); return m ? m[1] : ''; };
function ListingVideo({ value, onChange, hasVideo }) {
  const id = ytId(value);
  const shown = /^[\w-]{11}$/.test(String(value || '')) ? `https://youtu.be/${value}` : (value || '');
  return (
    <div style={{ marginTop: 22 }}>
      <h3 style={{ fontSize: '1rem', marginBottom: 4 }}>Video <span className="muted small">(optional)</span></h3>
      <p className="muted small" style={{ marginBottom: 10 }}>
        Have a walk-through on YouTube? Paste the link. No video? No problem: <b>we turn your photos into a short video automatically</b> once your listing is approved.
      </p>
      <Fld label="YouTube link">
        <input type="url" inputMode="url" value={shown} onChange={e => onChange(e.target.value)} placeholder="https://youtu.be/… or https://www.youtube.com/watch?v=…" />
      </Fld>
      {value && !id && <p className="notice err" style={{ marginTop: 6 }}>That doesn't look like a YouTube link.</p>}
      {id && <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="YouTube video preview" style={{ marginTop: 10, width: 240, maxWidth: '100%', borderRadius: 10 }} />}
      {hasVideo && <p className="muted small" style={{ marginTop: 8 }}><Icon name="check" size={14} /> A photo video has been made from your photos.</p>}
    </div>
  );
}

/* ---------------- Listing activity (counts only: Leonards Homes' sales team handles buyers) ---------------- */
function Inbox() {
  const { reloadKey, setCounts } = useMe();
  const [d, setD] = useState(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('views');
  useEffect(() => { get('account/inbox').then(setD); setCounts(c => ({ ...c, inbox: 0 })); }, [reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <div className="card panel empty">Loading…</div>;
  const done = d.rows.reduce((s, r) => s + (+r.viewings_done || 0), 0);
  const s = q.trim().toLowerCase();
  const rows = d.rows.filter(r => !s || r.title.toLowerCase().includes(s))
    .sort((a, b) => sort === 'recent' ? String(b.last || '').localeCompare(String(a.last || '')) : (+b[sort] || 0) - (+a[sort] || 0));
  const max = k => Math.max(1, ...d.rows.map(r => +r[k] || 0));
  const bar = (r, k, cls) => <div className={`act-bar ${cls}`}><i style={{ width: `${(+r[k] || 0) / max(k) * 100}%` }} /></div>;
  return (
    <>
      <div className="kpis o-kpis">
        <div className="card kpi k2"><div className="ic"><Icon name="eye" /></div><b>{Number(d.views || 0).toLocaleString()}</b><span>Views on the website</span></div>
        <div className="card kpi k3"><div className="ic"><Icon name="mail" /></div><b>{d.enquiries}</b><span>Enquiries</span></div>
        <div className="card kpi k4"><div className="ic"><Icon name="calendar" /></div><b>{d.tours}</b><span>Viewing requests</span></div>
        <div className="card kpi k1"><div className="ic"><Icon name="check" /></div><b>{done}</b><span>Viewings done</span></div>
      </div>
      <div className="card m-toolbar">
        <div className="m-tb-title"><h2>Activity per listing</h2><p>Our sales team handles every enquiry and viewing for you</p></div>
        <div className="m-tb-row">
          <SearchField value={q} onChange={setQ} placeholder="Search listings…" />
          <SelectField value={sort} onChange={setSort} label="Sort by">
            <option value="views">Most viewed</option><option value="enquiries">Most enquiries</option><option value="tours">Most viewing requests</option><option value="recent">Latest activity</option>
          </SelectField>
        </div>
      </div>
      {!d.rows.length ? <div className="card panel"><div className="o-empty"><span><Icon name="eye" /></span><h3>No activity yet</h3><p className="muted">Post a property: views, enquiries and viewings appear here once it is live.</p><Link to="/post" className="btn btn-primary">Post a property</Link></div></div>
        : !rows.length ? <div className="card panel"><Empty>No listing matches “{q}”.</Empty></div> : (
          <div className="act-grid">{rows.map(r => (
            <article key={r.id} className="card act-card">
              <div className="act-top"><h3 title={r.title}>{r.title}</h3><span className="muted small">{r.last ? `Last activity ${ago(r.last)}` : 'No activity yet'}</span></div>
              <div className="act-views"><b>{Number(r.views || 0).toLocaleString()}</b><span>views</span></div>
              {bar(r, 'views', 'v')}
              <div className="act-rows">
                <div><span><Icon name="mail" size={14} />Enquiries</span><b>{r.enquiries}</b></div>{bar(r, 'enquiries', 'e')}
                <div><span><Icon name="calendar" size={14} />Viewing requests</span><b>{r.tours}</b></div>{bar(r, 'tours', 't')}
                <div><span><Icon name="check" size={14} />Viewings done</span><b>{r.viewings_done}</b></div>
              </div>
            </article>
          ))}</div>
        )}
      <div className="o-trust">
        <span><Icon name="shield" /></span>
        <div><b>How it works:</b> buyers and tenants who are interested send their details to your property handler at Leonards Homes, never to you. Your handler arranges viewings, negotiates and contacts you when there is a serious offer or anything to agree.</div>
      </div>
      <ScamNote />
    </>
  );
}

/* ---------------- Notifications ---------------- */
const N_KIND = { listing: ['Listing', 'home'], interest: ['Interest', 'eye'], tour: ['Tour', 'calendar'], payment: ['Payment', 'wallet'],
  promotion: ['Promotion', 'tag'], announcement: ['Announcement', 'megaphone'], update: ['Property update', 'home'], system: ['System', 'shield'] };

/** Opens a notification link: dashboard pages in-app, website pages in the same tab, other sites in a new tab. */
function useOpenLink() {
  const nav = useNavigate();
  return url => {
    if (!url) return;
    if (url.startsWith('/account/') || url === '/account') nav(url.slice(8) || '/');
    else if (url.startsWith('/')) location.href = BASE + url;
    else window.open(url, '_blank', 'noopener');
  };
}

function NoteItem({ n, onRead, compact }) {
  const open = useOpenLink();
  const [label, ic] = N_KIND[n.kind] || N_KIND.system;
  const click = () => { if (!n.read) onRead(n); if (n.url) open(n.url); };
  const time = new Date(String(n.created_at).replace(' ', 'T'));
  return (
    <div className={`note-item k-${n.kind}${n.read ? '' : ' unread'}${compact ? ' compact' : ''}`}>
      <span className={`ni-ic k-${n.kind}`} aria-hidden="true"><Icon name={ic} size={compact ? 15 : 18} /></span>
      <div className="ni-body">
        <div className="ni-top"><span className="ni-kind">{label}</span>
          <span className="muted small" title={time.toLocaleString('en-GB')}>{compact ? ago(n.created_at) : time.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span></div>
        <button type="button" className="ni-title" onClick={click}>{n.title}</button>
        {!compact && n.body && <div className="ni-text" dangerouslySetInnerHTML={{ __html: n.body }} />}
        {!compact && (n.url || !n.read) && <div className="ni-acts">
          {n.url && <button type="button" className="btn btn-primary btn-sm" onClick={click}>Open<Icon name="arrow" size={14} /></button>}
          {!n.read && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRead(n)}><Icon name="check" size={14} />Mark as read</button>}
        </div>}
      </div>
      {!n.read && <i className="ni-dot" aria-label="Unread" />}
    </div>
  );
}

function useNoteActions(setRows) {
  const { setCounts } = useMe();
  const read = async n => {
    setRows(rs => rs && rs.map(x => x.id === n.id ? { ...x, read: true } : x));
    try { const r = await post(`account/notifications/${n.id}/read`); setCounts(c => ({ ...c, notes: r.unread })); } catch (e) { /* stays unread next load */ }
  };
  const readAll = async () => {
    setRows(rs => rs && rs.map(x => ({ ...x, read: true })));
    try { await post('account/notifications/read-all'); setCounts(c => ({ ...c, notes: 0 })); } catch (e) { /* ignore */ }
  };
  return { read, readAll };
}

function Bell() {
  const { counts, reloadKey } = useMe();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState(null);
  const { read, readAll } = useNoteActions(setRows);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => { if (open) get('account/notifications?limit=8').then(r => setRows(r.rows)).catch(() => setRows([])); }, [open, reloadKey]);
  useEffect(() => {
    if (!open) return;
    const esc = e => e.key === 'Escape' && setOpen(false);
    const away = e => !e.target.closest?.('.bell-wrap') && setOpen(false);
    addEventListener('keydown', esc); addEventListener('mousedown', away);
    return () => { removeEventListener('keydown', esc); removeEventListener('mousedown', away); };
  }, [open]);
  return (
    <div className="bell-wrap">
      <button className="icon-btn bell" aria-label={`Notifications${counts.notes ? `, ${counts.notes} unread` : ''}`} aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <Icon name="bell" size={19} />{counts.notes > 0 && <em className="bell-n">{counts.notes > 99 ? '99+' : counts.notes}</em>}
      </button>
      {open && (
        <div className="bell-pop" role="dialog" aria-label="Notifications">
          <div className="bell-head"><b>Notifications</b>{counts.notes > 0 && <button className="btn btn-ghost btn-sm" onClick={readAll}>Mark all as read</button>}</div>
          <div className="bell-list">
            {!rows ? <p className="muted small" style={{ padding: 16 }}>Loading…</p>
              : rows.length ? rows.map(n => <NoteItem key={n.id} n={n} onRead={read} compact />)
                : <div className="bell-empty"><Icon name="bell" /><p>You're all caught up.</p></div>}
          </div>
          <Link className="bell-foot" to="/notifications">See all notifications</Link>
        </div>
      )}
    </div>
  );
}

/** Groups notifications under Today / Yesterday / This week / Earlier. */
function groupByDay(rows) {
  const day = d => { const x = new Date(String(d).replace(' ', 'T')); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const today = now.getTime();
  const name = t => t === today ? 'Today' : t === today - 864e5 ? 'Yesterday' : t > today - 7 * 864e5 ? 'This week' : 'Earlier';
  const out = [];
  rows.forEach(n => { const g = name(day(n.created_at)); const last = out[out.length - 1]; if (last && last[0] === g) last[1].push(n); else out.push([g, [n]]); });
  return out;
}

function NotificationsPage() {
  const { reloadKey, counts } = useMe();
  const [rows, setRows] = useState(null);
  const [more, setMore] = useState(false);
  const [filter, setFilter] = useState('all');
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const { read, readAll } = useNoteActions(setRows);
  const qs = before => `account/notifications?limit=20&filter=${filter}&kind=${kind}&q=${encodeURIComponent(q)}${before ? '&before=' + before : ''}`;
  useEffect(() => {
    const t = setTimeout(() => get(qs()).then(r => { setRows(r.rows); setMore(r.has_more); }).catch(() => setRows([])), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [filter, kind, q, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadMore = () => get(qs(rows[rows.length - 1].id)).then(r => { setRows(rs => [...rs, ...r.rows]); setMore(r.has_more); });
  const filtered = filter !== 'all' || kind || q;
  return (
    <>
      <div className="card m-toolbar">
        <div className="m-tb-title">
          <h2>Notifications</h2>
          <p>{counts.notes ? <><b>{counts.notes}</b> unread</> : "You're all caught up"}</p>
        </div>
        {counts.notes > 0 && <button className="btn btn-outline btn-sm m-tb-action" onClick={readAll}><Icon name="check" size={15} />Mark all as read</button>}
        <div className="m-tb-row">
          <div className="seg" role="group" aria-label="Show">
            {[['all', 'All'], ['unread', `Unread${counts.notes ? ` (${counts.notes})` : ''}`]].map(([k, l]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
          </div>
          <SelectField value={kind} onChange={setKind} label="Type">
            <option value="">All types</option>{Object.entries(N_KIND).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </SelectField>
          <SearchField value={q} onChange={setQ} placeholder="Search notifications…" />
        </div>
      </div>

      {!rows ? <div className="card panel empty">Loading…</div> : !rows.length ? (
        <div className="card panel"><div className="o-empty"><span><Icon name="bell" /></span>
          <h3>{filtered ? 'Nothing matches' : filter === 'unread' ? "You're all caught up" : 'No notifications yet'}</h3>
          <p className="muted">{filtered ? 'Try another filter or clear the search.' : 'Updates about your listings, viewings, tours, offers and announcements will appear here.'}</p>
          {filtered && <button className="btn btn-outline btn-sm" onClick={() => { setFilter('all'); setKind(''); setQ(''); }}>Clear filters</button>}</div></div>
      ) : (
        <div className="card panel n-panel">
          {groupByDay(rows).map(([g, items]) => (
            <section key={g} className="n-group" aria-label={g}>
              <h3>{g}</h3>
              <div className="note-list">{items.map(n => <NoteItem key={n.id} n={n} onRead={read} />)}</div>
            </section>
          ))}
          {more && <div style={{ textAlign: 'center', marginTop: 16 }}><button className="btn btn-outline" onClick={loadMore}>Load older notifications</button></div>}
        </div>
      )}
    </>
  );
}

/* ---------------- My booked tours ---------------- */
const TOUR_STATUS = { requested: ['Waiting for confirmation', 'pending'], confirmed: ['Confirmed', 'approved'], completed: ['Done', 'sold'], cancelled: ['Cancelled', 'rejected'], no_show: ['Missed', 'rejected'] };
const cedi = n => 'GH₵ ' + Number(n || 0).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = s => s ? new Date(String(s).replace(' ', 'T')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
/** Booking fee badge: Paid (green, amount + date), Pending, Unpaid, Failed, Refunded, Waived. */
function PayBadge({ t }) {
  if (!t.fee || t.payment_status === 'not_required') return null;
  const [label, cls, extra] = {
    paid: ['Paid', 'pay-paid', `${t.amount || cedi(t.fee)} · ${day(t.paid_at)}${t.paid_with ? ` · ${t.paid_with}` : ''}`],
    pending: ['Payment pending', 'pay-pending', `${t.amount || cedi(t.fee)} · waiting for Paystack to confirm`],
    unpaid: ['Unpaid', 'pay-unpaid', `${t.amount || cedi(t.fee)} · ${t.payment_option === 'pay_on_arrival' ? 'pay on arrival' : 'to pay before the tour'}`],
    failed: ['Payment failed', 'pay-failed', `${t.amount || cedi(t.fee)} · no money was taken`],
    refunded: ['Refunded', 'pay-refunded', t.amount || cedi(t.fee)],
    waived: ['Fee waived', 'pay-waived', 'No booking fee for this tour'],
  }[t.payment_status] || [t.payment_status, '', ''];
  return <li className="tc-pay"><Icon name="wallet" size={14} /><span className={`tag ${cls}`}>{label}</span><span>{extra}</span>
    {t.receipt_url && <a href={t.receipt_url} target="_blank" rel="noopener"><u>Receipt</u></a>}</li>;
}

function TourCard({ t, onChange }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const [y, mo, d] = t.tour_date.split('-').map(Number);
  const date = new Date(y, mo - 1, d);
  const [label, cls] = TOUR_STATUS[t.status] || [t.status, ''];
  const cancel = async () => {
    if (!(await confirmDialog({ title: 'Cancel this tour?', message: `Your tour of "${t.property_title}" on ${t.when} will be cancelled and the agent will be told.`, confirmLabel: 'Cancel tour', cancelLabel: 'Keep my tour', danger: true }))) return;
    setBusy('cancel');
    try { const r = await post(`account/tours/${t.id}/cancel`); toast(r.message); onChange(); } catch (e) { toast(e.message, 'err'); }
    setBusy('');
  };
  const pay = async () => {
    setBusy('pay');
    try {
      const r = await post(`account/tours/${t.id}/pay`);
      if (await openPaystack(r) === 'redirect') return;   // the popup can't load: the browser is opening Paystack's full page
      setBusy('check');
      const p = await paymentResult(r.reference);   // the server asks Paystack
      if (p.paid) toast(`Payment received: ${p.amount}. Thank you!`);
      else if (p.attempt_status === 'pending') toast('Not confirmed yet. If you approved it on your phone, do not pay again: this page updates when it is confirmed.');
      else toast('The payment was not completed. You can try again.', 'err');
    } catch (e) { toast(e.message, 'err'); }
    setBusy(''); onChange();
  };
  return (
    <article className={`tour-card${t.upcoming ? '' : ' past'}`}>
      <div className="tc-date" aria-hidden="true">
        <span>{date.toLocaleDateString('en-GB', { month: 'short' })}</span><b>{d}</b><span>{date.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
      </div>
      {t.cover ? <img className="tc-img" src={t.cover} alt="" loading="lazy" /> : <div className="tc-img ph"><Icon name="home" /></div>}
      <div className="tc-body">
        <div className="tc-top">
          <span className={`tag ${cls}`}>{label}</span>
          <span className="muted small">Ref #{t.ref}</span>
        </div>
        <h3>{t.property_id ? <a href={`${BASE}/property/${t.property_id}`} target="_blank" rel="noopener">{t.property_title}</a> : t.property_title}</h3>
        <ul className="tc-meta">
          <li><Icon name="calendar" size={14} />{t.when}</li>
          <li><Icon name={t.tour_type === 'video' ? 'video' : 'pin'} size={14} />{t.tour_type === 'video' ? 'Video call tour' : (t.location || 'In-person tour')}</li>
          {t.agent && <li><Icon name="user" size={14} />With {t.agent} from Leonards Homes</li>}
          <PayBadge t={t} />
        </ul>
        {t.rescheduled && <p className="tc-moved"><Icon name="calendar" size={14} />Moved from {t.rescheduled.from}{t.rescheduled.reason ? `: ${t.rescheduled.reason}` : ''}</p>}
        {(t.can_pay || t.can_cancel || t.whatsapp_change) && (
          <div className="tc-acts">
            {t.can_pay && <button className="btn btn-primary btn-sm" onClick={pay} disabled={!!busy}><Icon name="wallet" size={15} />{busy === 'check' ? 'Checking payment…' : busy === 'pay' ? 'Opening payment…' : t.payment_status === 'failed' ? `Try again · ${cedi(t.fee)}` : `Pay ${cedi(t.fee)}`}</button>}
            {t.whatsapp_change && <a className="btn btn-outline btn-sm" href={t.whatsapp_change} target="_blank" rel="noopener"><Icon name="chat" size={15} />Change time</a>}
            {t.can_cancel && <button className="btn btn-ghost btn-sm" onClick={cancel} disabled={!!busy}>{busy === 'cancel' ? 'Cancelling…' : 'Cancel tour'}</button>}
          </div>
        )}
      </div>
    </article>
  );
}

function useTours() {
  const { reloadKey } = useMe();
  const [d, setD] = useState(null);
  const load = () => get('account/tours').then(setD).catch(() => setD({ rows: [] }));
  useEffect(() => { load(); }, [reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return [d, load];
}

function Tours() {
  const { setCounts } = useMe();
  const [d, load] = useTours();
  const [tab, setTab] = useState('upcoming');
  useEffect(() => setCounts(c => ({ ...c, tours: 0 })), []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <div className="card panel empty">Loading…</div>;
  const up = d.rows.filter(t => t.upcoming).sort((a, b) => (a.tour_date + a.time_slot).localeCompare(b.tour_date + b.time_slot));
  const past = d.rows.filter(t => !t.upcoming);
  const list = tab === 'upcoming' ? up : past;
  return (
    <>
      <div className="card m-toolbar">
        <div className="m-tb-title"><h2>My booked tours</h2><p>Tours you booked while signed in, or on this device before signing in</p></div>
        <div className="m-tb-row">
          <div className="tabs" role="tablist">
            <button className="tab" role="tab" aria-selected={tab === 'upcoming'} onClick={() => setTab('upcoming')}>Upcoming<span className="n">{up.length}</span></button>
            <button className="tab" role="tab" aria-selected={tab === 'past'} onClick={() => setTab('past')}>Past & cancelled<span className="n">{past.length}</span></button>
          </div>
          <a className="btn btn-primary" href={`${BASE}/properties`}><Icon name="search" size={16} />Find a property</a>
        </div>
      </div>
      <ScamNote />
      {list.length ? <div className="tour-list">{list.map(t => <TourCard key={t.id} t={t} onChange={load} />)}</div>
        : <div className="card panel"><div className="o-empty"><span><Icon name="calendar" /></span>
          <h3>{tab === 'upcoming' ? 'No upcoming tours' : 'No past tours yet'}</h3>
          <p className="muted">{tab === 'upcoming' ? 'Open any property on the website and press Book a Tour: it will show up here.' : 'Tours you have done or cancelled are listed here.'}</p>
          {tab === 'upcoming' && <a className="btn btn-primary" href={`${BASE}/properties`}>Browse properties</a>}</div></div>}
    </>
  );
}

function Profile() {
  const { member, setMember } = useMe();
  const toast = useToast();
  const [f, setF] = useState({ name: member.name, phone: member.phone });
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm: '' });
  const [busy, setBusy] = useState('');
  const dirty = f.name !== member.name || f.phone !== member.phone;
  const save = async e => {
    e.preventDefault(); setBusy('details');
    try { const r = await post('account/profile', f); setMember(r.member); toast('Profile saved'); } catch (ex) { toast(ex.message, 'err'); }
    setBusy('');
  };
  const savePw = async e => {
    e.preventDefault();
    if (pw.new_password !== pw.confirm) return toast('The new passwords do not match.', 'err');
    setBusy('pw');
    try { await post('account/profile', { name: member.name, phone: member.phone, current_password: pw.current_password, new_password: pw.new_password }); setPw({ current_password: '', new_password: '', confirm: '' }); toast('Password changed'); }
    catch (ex) { toast(ex.message, 'err'); }
    setBusy('');
  };
  const strong = pw.new_password.length >= 10 && /[a-z]/i.test(pw.new_password) && /\d/.test(pw.new_password);
  return (
    <div className="prof-grid">
      <aside className="card prof-card">
        <div className="prof-cover" aria-hidden="true" />
        <span className="prof-av" aria-hidden="true">{(member.name || 'M').trim()[0].toUpperCase()}</span>
        <h2>{member.name}</h2>
        <span className="prof-type">{TYPE_NAME[member.type] || member.type}{member.verified ? <> · <Icon name="check" size={13} /> verified</> : ''}</span>
        <ul className="prof-facts">
          <li><Icon name="mail" size={16} /><span><small>Email</small>{member.email}</span></li>
          <li><Icon name="phone" size={16} /><span><small>Phone / WhatsApp</small>{member.phone || '—'}</span></li>
          <li><Icon name="calendar" size={16} /><span><small>Member since</small>{fmtDate(member.created_at)}</span></li>
        </ul>
        <p className="muted small">To change your email address or account type, please contact Leonards Homes.</p>
      </aside>

      <div className="prof-forms">
        <form className="card panel" onSubmit={save}>
          <div className="panel-head"><div><h2>Personal details</h2><p>Used by our team to contact you about your properties and tours</p></div></div>
          <div className="form-grid">
            <Fld label="Full name"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required maxLength={120} autoComplete="name" /></Fld>
            <Fld label="Phone / WhatsApp"><input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} required maxLength={30} autoComplete="tel" /></Fld>
            <Fld label="Account type" hint="Set by Leonards Homes. Contact us if it needs to change."><input value={TYPE_NAME[member.type] || member.type} disabled /></Fld>
            <Fld label="Email"><input value={member.email} disabled /></Fld>
          </div>
          <div className="prof-actions"><button className="btn btn-primary" disabled={!dirty || busy === 'details'}>{busy === 'details' ? 'Saving…' : 'Save changes'}</button></div>
        </form>

        <form className="card panel" onSubmit={savePw}>
          <div className="panel-head"><div><h2>Change password</h2><p>Use at least 10 characters with letters and numbers</p></div><Icon name="lock" /></div>
          <div className="form-grid">
            <Fld label="Current password" full><input type="password" value={pw.current_password} onChange={e => setPw({ ...pw, current_password: e.target.value })} required autoComplete="current-password" /></Fld>
            <Fld label="New password" hint={pw.new_password ? (strong ? '✓ Strong enough' : 'At least 10 characters, with letters and numbers') : ''}><input type="password" value={pw.new_password} onChange={e => setPw({ ...pw, new_password: e.target.value })} required minLength={10} autoComplete="new-password" /></Fld>
            <Fld label="Confirm new password" hint={pw.confirm && pw.confirm !== pw.new_password ? 'The passwords do not match' : ''}><input type="password" value={pw.confirm} onChange={e => setPw({ ...pw, confirm: e.target.value })} required minLength={10} autoComplete="new-password" /></Fld>
          </div>
          <div className="prof-actions"><button className="btn btn-primary" disabled={busy === 'pw' || !strong || pw.confirm !== pw.new_password || !pw.current_password}>{busy === 'pw' ? 'Saving…' : 'Change password'}</button></div>
        </form>
      </div>
    </div>
  );
}

/* ---------------- App ---------------- */
function App() {
  const [member, setMember] = useState(undefined);
  const [status, setStatus] = useState('off');
  const [reloadKey, setReloadKey] = useState(0);
  const [counts, setCounts] = useState({ inbox: 0, tours: 0, notes: 0 });
  const toast = useToast();
  const nav = useNavigate();
  useEffect(() => { get('account/me').then(r => { setCsrf(r.csrf); setMember(r.member); }).catch(e => { setCsrf(e.data?.csrf); setMember(null); }); }, []);

  // Real-time: listing approved/rejected, new enquiries and tour requests
  useEffect(() => {
    if (!member) return;
    const rt = createRealtime({ stream: 'account/stream', poll: 'account/events', channels: ['listing', 'inbox', 'tours', 'notify'] });
    const refreshNotes = () => get('account/notifications/count').then(r => setCounts(c => ({ ...c, notes: r.unread }))).catch(() => {});
    refreshNotes();
    const offs = [
      rt.on('notify', d => { if (d.toast) { toast(d.toast, 'live', { onClick: () => nav('/notifications') }); ding(); } refreshNotes(); setReloadKey(k => k + 1); }),
      rt.on('*', (ch, d) => { if (ch !== 'notify' && d?.notification_id) refreshNotes(); }),
      rt.on('tours', d => {
        if (d.toast) { toast(d.toast, 'live'); ding(); }
        if (!location.pathname.endsWith('/tours')) setCounts(c => ({ ...c, tours: c.tours + 1 }));
        setReloadKey(k => k + 1);
      }),
      rt.on('listing', d => { if (d.toast) { toast(d.toast, 'live'); ding(); } setReloadKey(k => k + 1); }),
      rt.on('inbox', d => { if (d.toast) { toast(d.toast, 'live'); ding(); } setCounts(c => ({ ...c, inbox: c.inbox + 1 })); setReloadKey(k => k + 1); }),
    ];
    rt.onStatus(setStatus);
    rt.start();
    return () => { offs.forEach(f => f()); rt.stop(); };
  }, [member?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const logout = async () => { await post('account/logout').catch(() => {}); setMember(null); };
  const ctx = useMemo(() => ({ member, setMember, logout, status, reloadKey, counts, setCounts }), [member, status, reloadKey, counts]); // eslint-disable-line react-hooks/exhaustive-deps

  if (member === undefined) return <div className="auth"><p className="muted">Loading…</p></div>;
  const guard = (el, title, crumb) => member ? <Shell title={title} crumb={crumb}>{el}</Shell> : <Navigate to={`/login?next=${encodeURIComponent(location.pathname.replace(BASE + '/account', '') || '/')}`} replace />;
  return (
    <Me.Provider value={ctx}>
      <Routes>
        <Route path="/login" element={member ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/register" element={member ? <Navigate to="/post" replace /> : <Register />} />
        <Route path="/forgot" element={<Forgot />} />
        <Route path="/reset" element={<Reset />} />
        <Route path="/" element={guard(<Overview />, `Hello, ${member?.name?.split(' ')[0] || ''}`, 'Your listings and requests at a glance')} />
        <Route path="/notifications" element={guard(<NotificationsPage />, 'Notifications', 'Listing updates, tours, offers and announcements')} />
        <Route path="/tours" element={guard(<Tours />, 'My booked tours', 'Dates, times, payments and changes for your property tours')} />
        <Route path="/post" element={guard(<Wizard key="new" />, 'Post a property', 'Advertise for free: 5 quick steps')} />
        <Route path="/listings" element={guard(<Listings />, 'My listings', 'Edit, mark as sold or delete')} />
        <Route path="/listings/:id/edit" element={guard(<Wizard />, 'Edit listing', 'Changes are saved between steps')} />
        <Route path="/inbox" element={guard(<Inbox />, 'Listing activity', 'Interest in your listings, handled by our sales team')} />
        <Route path="/profile" element={guard(<Profile />, 'Profile', 'Your account details')} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {member && <PromoPopup place="dashboard" />}
    </Me.Provider>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={BASE + '/account'}>
      <ToastProvider><App /></ToastProvider>
    </BrowserRouter>
  </StrictMode>
);
