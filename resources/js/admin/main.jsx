/* Leonards Homes - Admin dashboard (React). Every section reads and writes through the Laravel API. */
import Loading from './Loading';
import '../../css/admin.css';
import { StrictMode, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BASE, ago, del, get, post, setCsrf } from '../shared/api';
import { createRealtime } from '../shared/realtime';
import { Empty, Fld, LivePill, Modal, Switch, ToastProvider, confirmDialog, ding, useToast } from '../shared/ui';
import { AdminCtx, useAdmin, useLive } from './context';
import { ROLE_LABEL, SECTIONS, can } from './sections';
import { ThemeToggle } from '../shared/theme';
import ErrorBoundary from '../shared/ErrorBoundary';
import { Bars, Donut, Ic, Kpi, TableSearch, matchRow } from './ui';
import Crud from './Crud';
import Settings from './Settings';
import Payments from './Payments';
import UpdateBanner from '../shared/UpdateBanner';
import { MediaView as MediaMod } from './media';

const Tours = lazy(() => import('./Tours'));
const Review = lazy(() => import('./Review'));
const Menus = lazy(() => import('./Menus'));
const Appearance = lazy(() => import('./Appearance'));
const Analytics = lazy(() => import('./Analytics'));
const PagesMod = lazy(() => import('./Pages').then(m => ({ default: m.Pages })));
const LegalMod = lazy(() => import('./Pages').then(m => ({ default: m.Legal })));
const Access = lazy(() => import('./Access'));
const Notifications = lazy(() => import('./Notifications'));
const Promotions = lazy(() => import('./Promotions'));
const LOGO = 'https://leonardshomes.com/wp-content/uploads/2022/01/leonards-homes.png';

/* ---------------- Login / first-time setup ---------------- */
function Login({ onIn, needsSetup }) {
  const [setup, setSetup] = useState(needsSetup);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setErr(''); setBusy(true);
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (setup) { await post('admin/setup', f); setSetup(false); }
      const r = await post('admin/login', { email: f.email, password: f.password });
      onIn(r);
    } catch (ex) { setErr(ex.message); setBusy(false); }
  };
  return (
    <div className="auth">
      <div className="auth-theme"><ThemeToggle Icon={Ic} /></div>
      <span className="blob b1" /><span className="blob b2" />
      <form className="auth-card" onSubmit={submit}>
        <div className="logo"><img src={LOGO} alt="Leonards Homes" /></div>
        <h1>{setup ? 'Create the first admin' : 'Staff login'}</h1>
        <p className="sub">{setup ? 'One-time setup: this account becomes the Super Admin.' : 'Sign in to manage the Leonards Homes website'}</p>
        {setup && <><label htmlFor="n">Full name</label><input id="n" name="name" required autoComplete="name" /></>}
        <label htmlFor="e">Email</label><input id="e" name="email" type="email" required autoComplete="username" />
        <label htmlFor="p">Password</label><input id="p" name="password" type="password" required minLength={setup ? 10 : undefined} autoComplete={setup ? 'new-password' : 'current-password'} />
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Please wait…' : setup ? 'Create account' : 'Sign in'}</button>
        <p className="err" role="alert">{err}</p>
        <div className="links"><a href={BASE + '/'}>← Back to the website</a></div>
      </form>
    </div>
  );
}

/* ---------------- Dashboard ---------------- */
function Dashboard() {
  const { user } = useAdmin();
  const nav = useNavigate();
  const [s, setS] = useState(null);
  const [recent, setRecent] = useState(null);
  const load = () => {
    get('admin/stats').then(setS).catch(() => {});
    if (can(user, 'leads')) get('admin/e/leads').then(r => setRecent(r.rows.slice(0, 6)));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('leads', load); useLive('tours', load); useLive('review', load); useLive('properties', load);
  if (!s) return <Loading />;
  const conv = s.leads_total ? Math.round(s.closed / s.leads_total * 100) : 0;
  const months = s.by_month.map(m => ({ m: m.m, n: +m.n, t: +(s.tours_by_month.find(t => t.m === m.m)?.n || 0) }));
  s.tours_by_month.forEach(t => { if (!months.find(m => m.m === t.m)) months.push({ m: t.m, n: 0, t: +t.n }); });
  return (
    <>
      <div className="kpis">
        <Kpi icon="home" value={s.properties} label="Live properties" />
        <Kpi icon="inbox" value={s.leads_new} label="New leads to answer" />
        <Kpi icon="calendar" value={s.tours_requested} label="Tour requests to confirm" />
        <Kpi icon="check" value={`${conv}%`} label="Leads closed" />
      </div>
      <div className="kpis">
        <Kpi icon="trend" value={s.leads_week} label="Leads this week" />
        <Kpi icon="calendar" value={s.tours_upcoming} label="Upcoming tours" />
        {s.tour_fees_month && <button type="button" className="kpi-link" onClick={() => nav('/tours')}><Kpi icon="wallet" value={s.tour_fees_month.label} label={`Tour fees this month · ${s.tour_fees_month.count} paid`} /></button>}
        {s.pending_review !== null && <Kpi icon="shield" value={s.pending_review} label="Listings to review" />}
        {s.members !== null && <Kpi icon="users" value={s.members} label="Member accounts" />}
      </div>
      {(s.owner_leads_new !== null || s.promos_live !== null || s.notes_read_rate !== null) && (
        <div className="kpis">
          {s.owner_leads_new !== null && <button type="button" className="kpi-link" onClick={() => nav('/leads')}><Kpi icon="home" value={s.owner_leads_new} label="New owner leads (sell / let)" /></button>}
          {s.owner_leads_month !== null && <Kpi icon="trend" value={s.owner_leads_month} label="Owner leads this month" />}
          {s.promos_live !== null && <button type="button" className="kpi-link" onClick={() => nav('/promotions')}><Kpi icon="megaphone" value={s.promos_live} label={`Live promotions · ${s.promo_ctr}% click rate (30 days)`} /></button>}
          {s.notes_read_rate !== null && <button type="button" className="kpi-link" onClick={() => nav('/notifications')}><Kpi icon="bell" value={s.notes_read_rate} fmt={v => `${v}%`} label="Notifications read (30 days)" /></button>}
        </div>
      )}
      <div className="grid-2">
        <div className="card panel"><div className="panel-head"><div><h2>Leads & tours per month</h2><p>Last 6 months</p></div>
          <ul className="legend"><li><i style={{ background: 'var(--sky)' }} />Leads</li><li><i style={{ background: '#2b30a6' }} />Tours</li></ul></div>
          <Bars data={months} value="n" alt="t" /></div>
        <div className="card panel"><div className="panel-head"><div><h2>What buyers want</h2><p>Leads by interest</p></div></div>
          <Donut data={s.by_interest} total={s.leads_total} /></div>
      </div>
      {recent && (
        <div className="card panel">
          <div className="panel-head"><div><h2>Latest enquiries</h2><p>Fast replies win more buyers</p></div><button className="btn btn-ghost" onClick={() => nav('/leads')}>View all leads</button></div>
          {recent.length ? recent.map(r => (
            <div key={r.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--line)', flexWrap: 'wrap' }}>
              <span className={`tag ${r.status}`}>{r.status}</span><b>{r.name}</b><span className="muted small" style={{ flex: 1 }}>{r.interest} · {r.property || 'General'}</span><span className="muted small">{ago(r.created_at)}</span>
            </div>
          )) : <p className="muted">No enquiries yet.</p>}
        </div>
      )}
    </>
  );
}

function Activity() {
  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState('');
  const load = () => get('admin/activity').then(r => setRows(r.rows));
  useEffect(() => { load(); }, []);
  const list = (rows || []).filter(a => matchRow(a, search));
  return (
    <div className="card panel">
      <div className="panel-head"><div><h2>Recent activity</h2><p>Last 100 actions by staff{search && rows ? ` · ${list.length} match` + (list.length === 1 ? '' : 'es') : ''}</p></div>
        <div className="tools"><TableSearch value={search} onChange={setSearch} placeholder="Search by person, action or section…" /><button className="btn btn-outline btn-sm" onClick={load} aria-label="Refresh" title="Refresh"><Ic n="refresh" /></button></div></div>
      {!rows ? <Loading bare /> : !list.length ? <Empty icon="search">{search ? `Nothing matches “${search}”.` : 'No activity yet.'}</Empty> : (
        <div className="table-wrap"><table className="stack"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Section</th><th>Details</th></tr></thead>
          <tbody>{list.map((a, i) => <tr key={i}><td data-label="When" className="s" title={a.created_at}>{ago(a.created_at)}</td><td data-label="Who" className="t">{a.name || '—'}</td><td data-label="Action"><span className="tag viewing">{a.action}</span></td><td data-label="Section">{a.entity}{a.entity_id ? ' #' + a.entity_id : ''}</td><td data-label="Details" className="s">{a.details || ''}</td></tr>)}</tbody>
        </table></div>
      )}
    </div>
  );
}

function PasswordModal({ open, onClose }) {
  const toast = useToast();
  const submit = async e => {
    e.preventDefault();
    try { await post('admin/password', Object.fromEntries(new FormData(e.currentTarget))); toast('Password changed'); onClose(); } catch (ex) { toast(ex.message, 'err'); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Change password" labelledBy="pw-title">
      <form onSubmit={submit}>
        <div className="form-grid">
          <Fld label="Current password"><input type="password" name="current_password" required autoComplete="current-password" /></Fld>
          <Fld label="New password (10+ characters)"><input type="password" name="new_password" required minLength={10} autoComplete="new-password" /></Fld>
        </div>
        <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary">Save</button></div>
      </form>
    </Modal>
  );
}

/* ---------------- Shell ---------------- */
const VIEWS = { dashboard: Dashboard, tours: Tours, payments: Payments, review: Review, menus: Menus, appearance: Appearance, analytics: Analytics, pages: PagesMod, legal: LegalMod, media: MediaMod, settings: Settings, activity: Activity, access: Access, notifications: Notifications, promotions: Promotions };

function Section() {
  const { key = 'dashboard' } = useParams();
  const { user } = useAdmin();
  const sec = SECTIONS[key];
  if (!sec || !can(user, key)) return <Navigate to="/" replace />;
  const View = VIEWS[key];
  // Each data table has its own search box in its header
  return (
    <>
      <Topbar title={sec.label} crumb={sec.crumb} />
      <section className="view" key={key}>
        <Suspense fallback={<Loading />}>
          <ErrorBoundary key={key}>{View ? <View /> : <Crud entity={key} />}</ErrorBoundary>
        </Suspense>
      </section>
    </>
  );
}

function Topbar({ title, crumb }) {
  const { user, status, openMenu, sound, setSound } = useAdmin();
  return (
    <div className="topbar">
      <button className="icon-btn menu-btn" aria-label="Open menu" onClick={openMenu}><Ic n="menu" /></button>
      <div><h1>{title}</h1><div className="crumb">{crumb}</div></div>
      <div className="grow" />
      <LivePill status={status} />
      <ThemeToggle Icon={Ic} />
      <button className="icon-btn" aria-label={sound ? 'Turn notification sound off' : 'Turn notification sound on'} aria-pressed={sound} onClick={() => setSound(!sound)}><Ic n={sound ? 'bell' : 'bellOff'} /></button>
      <a className="icon-btn hide-sm" href={BASE + '/'} target="_blank" rel="noopener" aria-label="View website"><Ic n="ext" /></a>
      <div className="avatar" aria-hidden="true" title={user.name}>{(user.name || 'A').trim()[0].toUpperCase()}</div>
    </div>
  );
}

function Shell({ user, onOut, onUser }) {
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('off');
  const [badges, setBadges] = useState({});
  const [bump, setBump] = useState('');
  const [staff, setStaff] = useState([]);
  const [settings, setSettings] = useState({});
  const [pw, setPw] = useState(false);
  const [sound, setSoundState] = useState(() => localStorage.getItem('lh_sound') !== '0');
  const soundRef = useRef(sound);
  const setSound = v => { setSoundState(v); soundRef.current = v; try { localStorage.setItem('lh_sound', v ? '1' : '0'); } catch (e) { /* ignore */ } if (v) ding(); };
  const [rt] = useState(() => createRealtime({ stream: 'admin/stream', poll: 'admin/events',
    channels: ['leads', 'tours', 'properties', 'review', 'members', 'slides', 'developments', 'services', 'team', 'values', 'methods', 'users', 'pages', 'legal', 'menus', 'appearance', 'analytics', 'settings', 'media', 'access', 'notifications', 'promotions'] }));

  const refreshBadges = useCallback(() => get('admin/badges').then(b => setBadges(prev => {
    Object.keys(b).forEach(k => { if (b[k] > (prev[k] || 0)) { setBump(k); setTimeout(() => setBump(''), 600); } });
    return b;
  })).catch(() => {}), []);

  useEffect(() => {
    refreshBadges();
    if (can(user, 'leads') || can(user, 'tours')) get('admin/staff-list').then(r => setStaff(r.rows)).catch(() => {});
    get('site', { keepCsrf: true }).then(r => setSettings(r.settings)).catch(() => {});
    const offs = [
      rt.onStatus(setStatus),
      // The developer changed this user's access: reload permissions so the menu updates straight away
      rt.on('access', () => get('admin/me').then(r => onUser(r.user)).catch(() => {})),
      rt.on('*', (ch, d) => {
        if (['leads', 'tours', 'review'].includes(ch)) refreshBadges();
        // Toast + sound for new leads, tour bookings, listings for review (and anything sent "to you")
        if (d?.toast && d?.by?.id !== user.id) {
          const go = { leads: '/leads', tours: '/tours', review: '/review', members: '/members' }[ch];
          toast(d.toast, 'live', { onClick: go ? () => nav(go) : undefined });
          if (soundRef.current && ['created', 'submitted', 'assigned', 'paid'].includes(d.action)) ding();
          if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('Leonards Homes', { body: d.toast, icon: LOGO });
        }
      }),
    ];
    rt.start();
    return () => { offs.forEach(f => f()); rt.stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => { if ('Notification' in window && Notification.permission === 'default') { const f = () => { Notification.requestPermission(); removeEventListener('click', f); }; addEventListener('click', f); } }, []);
  useEffect(() => { const t = setInterval(() => !document.hidden && get('admin/me').catch(e => e.status === 401 && onOut()), 5 * 60 * 1000); return () => clearInterval(t); }, [onOut]);

  const logout = async () => { await post('admin/logout').catch(() => {}); onOut(); };
  const ctx = useMemo(() => ({ user, rt, staff, settings, status, openMenu: () => setOpen(true), sound, setSound }), [user, rt, staff, settings, status, sound]); // eslint-disable-line react-hooks/exhaustive-deps
  const active = loc.pathname.split('/')[1] || 'dashboard';
  let group = '';
  return (
    <AdminCtx.Provider value={ctx}>
      <div className="app">
        <aside id="side" className={`side${open ? ' open' : ''}`} aria-label="Admin sections">
          <div className="brand"><span><img src={LOGO} alt="" /></span><b>Leonards Homes<small>ADMIN</small></b></div>
          <nav>
            {Object.entries(SECTIONS).filter(([k]) => can(user, k)).map(([k, s]) => {
              const head = s.group !== group ? (group = s.group, <div className="label" key={'g' + k}>{s.group}</div>) : null;
              const n = s.badge ? badges[s.badge] : 0;
              return [head, (
                <button key={k} className={`nav-item${active === k ? ' active' : ''}`} aria-current={active === k ? 'page' : undefined} onClick={() => nav(k === 'dashboard' ? '/' : '/' + k)}>
                  <Ic n={s.icon} /><span>{s.label}</span>{n > 0 && <em className={`count${bump === s.badge ? ' bump' : ''}`} aria-label={`${n} new`}>{n}</em>}
                </button>
              )];
            })}
          </nav>
          <div className="foot"><b>{user.name}</b><small>{ROLE_LABEL[user.role] || user.role}</small>
            <div className="row"><button className="btn btn-ghost btn-sm" onClick={() => setPw(true)}><Ic n="key" />Password</button><button className="btn btn-ghost btn-sm" onClick={logout}><Ic n="logout" />Log out</button></div></div>
        </aside>
        <div className={`scrim${open ? ' open' : ''}`} onClick={() => setOpen(false)} />
        <main className="main">
          <Routes>
            <Route path="/" element={<Section />} />
            <Route path="/:key" element={<Section />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      <PasswordModal open={pw} onClose={() => setPw(false)} />
    </AdminCtx.Provider>
  );
}

function App() {
  const [state, setState] = useState(null);
  useEffect(() => {
    get('admin/me').then(r => { setCsrf(r.csrf); setState({ user: r.user }); })
      .catch(e => { setCsrf(e.data?.csrf); setState({ user: null, needsSetup: !!e.data?.needs_setup }); });
  }, []);
  if (!state) return <div className="auth"><Loading bare rows={3} /></div>;
  if (!state.user) return <Login needsSetup={state.needsSetup} onIn={r => { setCsrf(r.csrf); setState({ user: r.user }); }} />;
  return <Shell user={state.user} onOut={() => setState({ user: null })} onUser={u => setState({ user: u })} />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={BASE + '/admin'}>
      <ToastProvider><UpdateBanner /><App /></ToastProvider>
    </BrowserRouter>
  </StrictMode>
);
