/* Site settings: one page split into section cards with a sticky section menu (scroll-spy),
 * an "unsaved changes" bar, and dedicated controls (opening days, time-slot chips, image previews).
 * The booking fee + Paystack block saves on its own (TourFee.jsx). */
import { useEffect, useMemo, useRef, useState } from 'react';
import { get, post } from '../shared/api';
import { Fld, Switch, useToast } from '../shared/ui';
import Loading from './Loading';
import { Ic } from './ui';
import { useAdmin } from './context';
import { FeeSettings } from './TourFee';

const NAV = [
  ['contact', 'Contact details', 'call', 'Shown in the header, footer, contact page and WhatsApp buttons.'],
  ['social', 'Social media', 'link', 'Icons in the website footer. Leave a box empty to hide that icon.'],
  ['about', 'About page', 'file', 'Text and pictures on the About us page.'],
  ['tours', 'Tour bookings', 'calendar', 'When visitors can book a property tour.'],
  ['fee', 'Booking fee & payments', 'wallet', 'Tour booking fee, Paystack and Mobile Money. Saved with its own button.'],
  ['handlers', 'Property handlers', 'users', 'Who looks after each property and its enquiries.'],
  ['campaign', 'Homepage campaign', 'megaphone', 'The "Sell or let your property" band on the homepage.'],
  ['privacy', 'Privacy', 'shield', 'Cookie choices and visitor data.'],
];
const FEE_KEYS = ['tour_fee_enabled', 'tour_fee_amount', 'tour_fee_note', 'tour_fee_pay_now', 'tour_fee_pay_arrival', 'pay_momo_number', 'pay_momo_name'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const isUrl = v => /^https?:\/\/\S+$/i.test(String(v || '').trim());

function Section({ id, children, aside }) {
  const [, title, icon, desc] = NAV.find(n => n[0] === id);
  return (
    <section id={`st-${id}`} className="card st-sec" aria-labelledby={`st-${id}-h`}>
      <header className="st-sec-head">
        <span className="st-sec-ic"><Ic n={icon} /></span>
        <div className="st-sec-title"><h2 id={`st-${id}-h`}>{title}</h2><p>{desc}</p></div>
        {aside}
      </header>
      <div className="st-sec-body">{children}</div>
    </section>
  );
}

/** Text input with a small icon in front. */
const IconInput = ({ icon, ...p }) => <div className="st-iin"><Ic n={icon} /><input {...p} /></div>;

function TimeSlots({ value, onChange }) {
  const [t, setT] = useState('');
  const list = String(value || '').split(',').map(x => x.trim()).filter(Boolean);
  const save = arr => onChange([...new Set(arr)].sort().join(','));
  const add = () => { if (/^\d{2}:\d{2}$/.test(t)) { save([...list, t]); setT(''); } };
  return (
    <div className="st-slots">
      <div className="st-chips">
        {list.length ? list.map(x => (
          <span key={x} className="st-chip"><Ic n="clock" />{x}
            <button type="button" onClick={() => save(list.filter(y => y !== x))} aria-label={`Remove ${x}`}><Ic n="x" /></button></span>
        )) : <span className="muted small">No time slots: visitors can't pick a time.</span>}
      </div>
      <div className="st-slot-add">
        <input type="time" value={t} step={900} onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} aria-label="New time slot" />
        <button type="button" className="btn btn-outline btn-sm" onClick={add} disabled={!t}><Ic n="plus" />Add time</button>
      </div>
    </div>
  );
}

function ImgUrl({ label, value, onChange }) {
  return (
    <div className="fld st-img">
      <span className="fl">{label}</span>
      <div className="st-img-row">
        <div className="st-img-thumb">{isUrl(value) ? <img src={value} alt="" loading="lazy" onError={e => { e.currentTarget.style.display = 'none'; }} /> : <Ic n="image" />}</div>
        <IconInput icon="link" value={value || ''} onChange={e => onChange(e.target.value)} placeholder="https://…" />
      </div>
    </div>
  );
}

export default function Settings() {
  const toast = useToast();
  const { staff } = useAdmin();
  const [s, setS] = useState(null);
  const [orig, setOrig] = useState(null);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState('contact');
  const lock = useRef(0);

  useEffect(() => { get('admin/settings').then(r => { setS(r.rows); setOrig(r.rows); }).catch(e => toast(e.message, 'err')); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = useMemo(() => !!s && !!orig && Object.keys({ ...s, ...orig }).some(k => String(s[k] ?? '') !== String(orig[k] ?? '')), [s, orig]);

  // Warn before leaving the page with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const h = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  // Scroll-spy: highlight the section being read
  useEffect(() => {
    if (!s) return;
    const io = new IntersectionObserver(es => {
      if (Date.now() < lock.current) return;
      const vis = es.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActive(vis.target.id.slice(3));
    }, { rootMargin: '-90px 0px -55% 0px' });
    NAV.forEach(([id]) => { const el = document.getElementById(`st-${id}`); if (el) io.observe(el); });
    return () => io.disconnect();
  }, [!!s]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s) return <Loading />;
  const set = (k, v) => setS(x => ({ ...x, [k]: v }));
  const inp = k => ({ value: s[k] || '', onChange: e => set(k, e.target.value) });
  const go = id => { setActive(id); lock.current = Date.now() + 800; document.getElementById(`st-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  const blocked = String(s.tour_blocked_days ?? '').split(',').filter(Boolean);
  const toggleDay = d => set('tour_blocked_days', (blocked.includes(d) ? blocked.filter(x => x !== d) : [...blocked, d]).sort().join(','));
  const openDays = DAYS.filter((_, i) => !blocked.includes(String(i)));
  const slots = String(s.tour_slots || '').split(',').filter(x => x.trim());

  const save = async e => {
    e?.preventDefault();
    setBusy(true);
    const data = Object.fromEntries(Object.entries(s).filter(([k]) => !FEE_KEYS.includes(k)));   // the fee panel saves those
    try { await post('admin/settings', { data }); setOrig(s);toast('Settings saved: the website updates now'); }
    catch (ex) { toast(ex.message, 'err'); }
    setBusy(false);
  };

  return (
    <form className="st-page" onSubmit={save}>
      <div className="st-top">
        <div><h2>Site settings</h2><p>Contact details, pages, tour bookings and payments. Homepage slides are under <b>Content › Homepage Slides</b>.</p></div>
        <div className="st-top-acts">
          {dirty && <span className="st-dirty"><i />Unsaved changes</span>}
          <button className="btn btn-primary" type="submit" disabled={!dirty || busy}><Ic n="check" />{busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </div>

      <div className="st-layout">
        <nav className="st-nav" aria-label="Settings sections">
          {NAV.map(([id, title, icon]) => (
            <button type="button" key={id} className={active === id ? 'on' : ''} aria-current={active === id ? 'true' : undefined} onClick={() => go(id)}>
              <Ic n={icon} /><span>{title}</span>
            </button>
          ))}
        </nav>

        <div className="st-body">
          <Section id="contact">
            <div className="form-grid">
              <Fld label="Main phone"><IconInput icon="call" {...inp('phone1')} placeholder="+233 30 000 0000" /></Fld>
              <Fld label="Second phone"><IconInput icon="call" {...inp('phone2')} placeholder="Optional" /></Fld>
              <Fld label="WhatsApp number" hint="Country code, digits only, e.g. 233574825365"><IconInput icon="chat" {...inp('whatsapp')} inputMode="numeric" placeholder="233…" /></Fld>
              <Fld label="Email"><IconInput icon="mail" type="email" {...inp('email')} placeholder="info@…" /></Fld>
              <Fld label="Office address" full><IconInput icon="pin" {...inp('address')} /></Fld>
            </div>
          </Section>

          <Section id="social">
            <div className="form-grid">
              {[['facebook', 'Facebook'], ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['tiktok', 'TikTok']].map(([k, l]) => (
                <Fld key={k} label={l}><div className={`st-social${s[k] ? ' set' : ''}`}><IconInput icon="link" {...inp(k)} placeholder={`https://${k}.com/…`} />
                  {isUrl(s[k]) && <a className="icon-btn" href={s[k]} target="_blank" rel="noopener noreferrer" title={`Open ${l}`} aria-label={`Open ${l}`}><Ic n="ext" /></a>}</div></Fld>
              ))}
            </div>
          </Section>

          <Section id="about">
            <div className="form-grid">
              <Fld label="Page title" full><input {...inp('about_title')} /></Fld>
              <Fld label="Introduction" full><textarea rows={4} {...inp('about_intro')} /></Fld>
              <ImgUrl label="Main image" value={s.about_image1} onChange={v => set('about_image1', v)} />
              <ImgUrl label="Second image" value={s.about_image2} onChange={v => set('about_image2', v)} />
              <Fld label="Our vision"><textarea rows={4} {...inp('vision')} /></Fld>
              <Fld label="Our mission"><textarea rows={4} {...inp('mission')} /></Fld>
            </div>
          </Section>

          <Section id="tours" aside={<span className="st-sum">{openDays.length} days · {slots.length} slots{+s.tour_max_per_day ? ` · max ${+s.tour_max_per_day}/day` : ''}</span>}>
            <div className="fld">
              <span className="fl">Opening days</span>
              <div className="st-days" role="group" aria-label="Opening days">
                {DAYS.map((d, i) => {
                  const open = !blocked.includes(String(i));
                  return <button type="button" key={d} className={open ? 'open' : 'closed'} aria-pressed={open} onClick={() => toggleDay(String(i))}>
                    <b>{d}</b><small>{open ? 'Tours' : 'Closed'}</small></button>;
                })}
              </div>
              <div className="hint">Tap a day to close or open it for tours.</div>
            </div>
            <div className="fld">
              <span className="fl">Time slots</span>
              <TimeSlots value={s.tour_slots} onChange={v => set('tour_slots', v)} />
            </div>
            <div className="form-grid st-grid3">
              <Fld label="Booking window" hint="How far ahead visitors can book">
                <div className="st-suffix"><input type="number" min={1} max={365} {...inp('tour_days_ahead')} /><span>days</span></div></Fld>
              <Fld label="Most tours per day" hint="0 = no limit. A full day can't be picked.">
                <div className="st-suffix"><input type="number" min={0} max={200} {...inp('tour_max_per_day')} placeholder="0" /><span>tours</span></div></Fld>
              <Fld label="Most tours per time slot" hint="0 = no limit. A full slot shows as “Full”.">
                <div className="st-suffix"><input type="number" min={0} max={200} {...inp('tour_max_per_slot')} placeholder="0" /><span>tours</span></div></Fld>
            </div>
            <p className="muted small" style={{ margin: 0 }}>{(() => {
              const d = +s.tour_max_per_day || 0, sl = +s.tour_max_per_slot || 0;
              const perDay = sl ? Math.min(d || Infinity, sl * slots.length) : d;
              return !d && !sl ? 'No limit: any number of visitors can book the same day and time.'
                : `Up to ${sl ? `${sl} visitor${sl > 1 ? 's' : ''} per time slot` : 'any number per slot'}${perDay && perDay !== Infinity ? `, ${perDay} tour${perDay > 1 ? 's' : ''} per day at most` : ''}. Cancelled tours free their place. Staff can still reschedule into a full slot.`;
            })()}</p>
          </Section>

          <Section id="fee">
            <div className="form-grid"><FeeSettings /></div>
          </Section>

          <Section id="handlers">
            <div className="st-toggle-row">
              <div><b>Assign handlers automatically</b>
                <p>{s.handler_auto !== '0' ? 'New and newly approved properties go to the agent with the fewest properties.' : 'Off: choose each handler yourself in Properties.'}</p></div>
              <Switch checked={s.handler_auto !== '0'} onChange={v => set('handler_auto', v ? '1' : '0')} aria-label="Assign handlers automatically" />
            </div>
            <div className="form-grid">
              <Fld label="Fallback handler" hint="Used when there are no agents yet"><select {...inp('handler_default')}><option value="">Nobody (leave unassigned)</option>{staff.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Fld>
            </div>
            <p className="muted small">The handler receives the property's enquiries and tour requests and contacts the owner. Bulk changes: <b>Properties › Assign handlers</b>.</p>
          </Section>

          <Section id="campaign">
            <div className="st-toggle-row">
              <div><b>Show the band on the homepage</b>
                <p>{s.owner_cta_enabled !== '0' ? 'Shown: links to the Sell / let your property page and its owner form.' : 'Hidden from the homepage.'}</p></div>
              <Switch checked={s.owner_cta_enabled !== '0'} onChange={v => set('owner_cta_enabled', v ? '1' : '0')} aria-label="Show the owner campaign band" />
            </div>
            <div className={`form-grid${s.owner_cta_enabled === '0' ? ' st-dim' : ''}`}>
              <Fld label="Band title" full><input {...inp('owner_cta_title')} maxLength={200} placeholder="Own a property in Accra? Let us sell, rent or manage it." /></Fld>
              <Fld label="Band text" full hint={`${(s.owner_cta_text || '').length}/600`}><textarea rows={3} {...inp('owner_cta_text')} maxLength={600} placeholder="Free valuation, professional photos and video, verified buyers and tenants…" /></Fld>
            </div>
          </Section>

          <Section id="privacy">
            <div className="form-grid">
              <Fld label="Cookie policy version" hint="Raise it (e.g. 1.1) after changing the cookie policy: visitors are asked to choose again."><input {...inp('cookie_policy_version')} /></Fld>
            </div>
            <div className="st-toggle-row">
              <div><b>Store full visitor IP addresses</b>
                <p>{s.analytics_full_ip === '1' ? 'On: full IPs are kept and deleted after 30 days.' : 'Off (recommended): only anonymised IPs (last block zeroed). Turning it off clears stored full IPs.'}</p></div>
              <Switch checked={s.analytics_full_ip === '1'} onChange={v => set('analytics_full_ip', v ? '1' : '0')} aria-label="Store full visitor IP addresses" />
            </div>
          </Section>
        </div>
      </div>

      <div className={`st-savebar${dirty ? ' show' : ''}`} role="status" aria-live="polite">
        {dirty && <>
          <span><Ic n="edit" />You have unsaved changes</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setS(orig)} disabled={busy}>Discard</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}><Ic n="check" />{busy ? 'Saving…' : 'Save changes'}</button>
        </>}
      </div>
    </form>
  );
}
