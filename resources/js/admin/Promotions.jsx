/* Admin › Promotions: popup banners (images, text, button, dates, how often) with live preview and analytics. */
import { useEffect, useMemo, useState } from 'react';
import { asset, del, get, post } from '../shared/api';
import { Empty, Fld, Modal, Switch, confirmDialog, useToast } from '../shared/ui';
import { PromoCard } from '../shared/Promo';
import { Ic, Kpi, LineChart, TableSearch } from './ui';
import { useLive } from './context';
import { ImageField } from './media';
import RichText from './RichText';
import Loading from './Loading';

const PLACE = { site: 'Website', dashboard: 'Member dashboard', both: 'Website + dashboard' };
const FREQ = { once: 'Once per visitor', daily: 'Once a day', session: 'Once per visit', always: 'Every page load' };
const STATE = { live: ['Live', 'ok'], scheduled: ['Scheduled', 'warn'], expired: ['Expired', 'bad'], off: ['Off', ''] };
const toInput = s => s ? String(s).replace(' ', 'T').slice(0, 16) : '';
const fmt = s => s ? new Date(String(s).replace(' ', 'T')).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

/* ---------- Images: ordered list, add from library / upload / link ---------- */
function Images({ value, onChange }) {
  const move = (i, d) => { const a = [...value]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  return (
    <div className="promo-imgs">
      {value.map((src, i) => (
        <div key={src + i} className="pi">
          <img src={asset(src)} alt="" />
          <div className="pi-acts">
            <button type="button" className="icon-btn" aria-label="Move left" disabled={!i} onClick={() => move(i, -1)}><Ic n="left" /></button>
            <button type="button" className="icon-btn" aria-label="Move right" disabled={i === value.length - 1} onClick={() => move(i, 1)}><Ic n="right" /></button>
            <button type="button" className="icon-btn del" aria-label="Remove image" onClick={() => onChange(value.filter((_, x) => x !== i))}><Ic n="trash" /></button>
          </div>
          {i === 0 && <span className="pi-first">First</span>}
        </div>
      ))}
      {value.length < 10 && <div className="pi add"><ImageField value="" label="Promotion image" onChange={v => v && onChange([...value, v])} /></div>}
    </div>
  );
}

/* ---------- Editor ---------- */
function Editor({ row, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(() => ({
    id: row.id, title: row.title || '', description: row.description || '', images: row.images || [],
    button_label: row.button_label || '', button_url: row.button_url || '', placement: row.placement || 'site',
    frequency: row.frequency || 'daily', delay_seconds: row.delay_seconds ?? 4, starts_at: toInput(row.starts_at), ends_at: toInput(row.ends_at),
    active: row.active !== undefined ? !!+row.active : true, priority: row.priority ?? 0,
  }));
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = async e => {
    e.preventDefault(); setBusy(true);
    try { await post('admin/promotions', f); toast(f.id ? 'Promotion saved' : 'Promotion created'); onSaved(); onClose(); }
    catch (ex) { toast(ex.message, 'err'); }
    setBusy(false);
  };
  const preview = { ...f, images: f.images.map(asset) };
  return (
    <Modal open onClose={onClose} title={f.id ? 'Edit promotion' : 'New promotion'} size="lg">
      <form onSubmit={save}>
        <div className="composer">
          <div className="composer-form">
            <div className="fld full promo-switch"><Switch checked={f.active} onChange={v => set('active', v)} label={f.active ? 'Active: shows between the start and end dates' : 'Off: not shown anywhere'} /></div>
            <div className="form-grid">
              <Fld label="Title" full><input value={f.title} onChange={e => set('title', e.target.value)} maxLength={160} required placeholder="e.g. 10% off all East Legon apartments this month" /></Fld>
              <div className="fld full"><span className="fl">Description</span><RichText value={f.description} onChange={v => set('description', v)} label="Description" minHeight={120} /></div>
            </div>
            <h3 className="sub-h">Images (slideshow)</h3>
            <Images value={f.images} onChange={v => set('images', v)} />
            <p className="muted small">Up to 10 images. Wide photos (16:10) look best. Two or more images play as a slideshow.</p>

            <h3 className="sub-h">Button</h3>
            <div className="form-grid">
              <Fld label="Button text"><input value={f.button_label} onChange={e => set('button_label', e.target.value)} maxLength={60} placeholder="e.g. View the offer" /></Fld>
              <Fld label="Button link" hint="/properties, /property/12, /p/list-your-property or https://…"><input value={f.button_url} onChange={e => set('button_url', e.target.value)} placeholder="/properties" /></Fld>
            </div>

            <h3 className="sub-h">Where and when</h3>
            <div className="form-grid">
              <Fld label="Show on"><select value={f.placement} onChange={e => set('placement', e.target.value)}>{Object.entries(PLACE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Fld>
              <Fld label="How often"><select value={f.frequency} onChange={e => set('frequency', e.target.value)}>{Object.entries(FREQ).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Fld>
              <Fld label="Starts" hint="Empty = straight away"><input type="datetime-local" value={f.starts_at} onChange={e => set('starts_at', e.target.value)} /></Fld>
              <Fld label="Ends" hint="Empty = until you turn it off"><input type="datetime-local" value={f.ends_at} min={f.starts_at || undefined} onChange={e => set('ends_at', e.target.value)} /></Fld>
              <Fld label="Show after (seconds on the page)"><input type="number" min={0} max={60} value={f.delay_seconds} onChange={e => set('delay_seconds', e.target.value)} /></Fld>
              <Fld label="Priority" hint="If several are live, the highest shows first"><input type="number" min={-100} max={100} value={f.priority} onChange={e => set('priority', e.target.value)} /></Fld>
            </div>
          </div>
          <aside className="composer-preview" aria-label="Preview">
            <span className="muted small">Live preview</span>
            <div className="promo-preview"><PromoCard promo={preview} onClose={() => {}} preview /></div>
            <p className="muted small">{PLACE[f.placement]} · {FREQ[f.frequency].toLowerCase()} · after {f.delay_seconds || 0}s. Visitors who closed it see it again when you change the promotion.</p>
          </aside>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}><Ic n="check" />{busy ? 'Saving…' : 'Save promotion'}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Analytics for one promotion ---------- */
function Stats({ id, onClose }) {
  const [d, setD] = useState(null);
  useEffect(() => { get(`admin/promotions/${id}/stats`).then(setD).catch(() => setD({ series: [], row: {} })); }, [id]);
  const sum = k => (d?.series || []).reduce((s, x) => s + x[k], 0);
  return (
    <Modal open onClose={onClose} title={d?.row?.title ? `Performance: ${d.row.title}` : 'Performance'} size="lg" actions={<button className="btn btn-ghost" onClick={onClose}>Close</button>}>
      {!d ? <Loading rows={3} /> : (
        <>
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))' }}>
            <Kpi icon="eye" value={d.row.views} label="Views (all time)" />
            <Kpi icon="target" value={d.row.clicks} label="Button clicks (all time)" />
            <Kpi icon="trend" value={d.row.ctr} fmt={v => `${v}%`} label="Click rate" />
            <Kpi icon="x" value={d.row.closes} label="Closed without clicking" />
          </div>
          <div className="card panel">
            <div className="panel-head"><div><h2>Last 30 days</h2><p>{sum('views')} views · {sum('clicks')} clicks</p></div></div>
            <LineChart data={d.series} a="views" b="clicks" />
            <ul className="legend"><li><i style={{ background: '#1f7aa6' }} />Views</li><li><i style={{ background: '#2b30a6' }} />Clicks</li></ul>
          </div>
        </>
      )}
    </Modal>
  );
}

/* ---------- Main ---------- */
export default function Promotions() {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [edit, setEdit] = useState(null);
  const [stats, setStats] = useState(null);
  const load = () => get('admin/promotions').then(setD).catch(e => toast(e.message, 'err'));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('promotions', () => load());

  const list = useMemo(() => {
    if (!d) return [];
    const s = (q || '').toLowerCase();
    return d.rows.filter(p => (filter === 'all' || p.state === filter) && (!s || `${p.title} ${p.description || ''}`.toLowerCase().includes(s)));
  }, [d, filter, q]);

  const toggle = async (p, v) => {
    setD(x => ({ ...x, rows: x.rows.map(r => r.id === p.id ? { ...r, active: v ? 1 : 0 } : r) }));
    try { await post(`admin/promotions/${p.id}/active`, { active: v ? 1 : 0 }); toast(v ? 'Promotion turned on' : 'Promotion turned off'); load(); }
    catch (e) { toast(e.message, 'err'); load(); }
  };
  const remove = async p => {
    if (!(await confirmDialog({ title: 'Delete this promotion?', message: `"${p.title}" and its view and click statistics will be deleted. This cannot be undone.`, confirmLabel: 'Delete promotion', danger: true }))) return;
    try { await del(`admin/promotions/${p.id}`); toast('Deleted'); load(); } catch (e) { toast(e.message, 'err'); }
  };

  if (!d) return <Loading kpis rows={4} />;
  const t = d.totals;
  const counts = d.rows.reduce((a, p) => ({ ...a, [p.state]: (a[p.state] || 0) + 1 }), {});
  return (
    <>
      <div className="kpis">
        <Kpi icon="megaphone" value={t.live} label="Live now" />
        <Kpi icon="eye" value={t.views_30} label="Popup views (30 days)" />
        <Kpi icon="target" value={t.clicks_30} label="Button clicks (30 days)" />
        <Kpi icon="trend" value={t.ctr_30} fmt={v => `${v}%`} label="Click rate (30 days)" />
      </div>
      <div className="card panel">
        <div className="panel-head">
          <div><h2>Promotions</h2><p>Popup banners for offers, new properties and campaigns on the website and member dashboard</p></div>
          <div className="tools"><TableSearch value={q} onChange={setQ} placeholder="Search promotions…" /><button className="btn btn-primary" onClick={() => setEdit({})}><Ic n="plus" />New promotion</button></div>
        </div>
        <div className="filter-row">
          <div className="seg" role="group" aria-label="Status">{[['all', 'All'], ['live', 'Live'], ['scheduled', 'Scheduled'], ['expired', 'Expired'], ['off', 'Off']].map(([k, l]) =>
            <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}{k !== 'all' && counts[k] ? ` (${counts[k]})` : ''}</button>)}</div>
        </div>
        {!list.length ? <Empty icon="star">{d.rows.length ? 'Nothing matches.' : <>No promotions yet. <button className="btn btn-ghost btn-sm" onClick={() => setEdit({})}>Create the first one</button></>}</Empty> : (
          <div className="promo-list">
            {list.map(p => {
              const [sl, sc] = STATE[p.state];
              return (
                <article key={p.id} className={`promo-row s-${p.state}`}>
                  <div className="pr-thumb">{p.thumbs[0] ? <img src={p.thumbs[0]} alt="" loading="lazy" /> : <Ic n="megaphone" />}{p.thumbs.length > 1 && <span>{p.thumbs.length} images</span>}</div>
                  <div className="pr-main">
                    <div className="pr-top"><span className={`tag ${sc}`}>{sl}</span><span className="s">{PLACE[p.placement]} · {FREQ[p.frequency]}</span></div>
                    <h3>{p.title}</h3>
                    <div className="s">{p.starts_at || p.ends_at ? <>{p.starts_at ? fmt(p.starts_at) : 'Now'} → {p.ends_at ? fmt(p.ends_at) : 'no end date'}</> : 'No dates: runs while switched on'}</div>
                  </div>
                  <div className="pr-stats" aria-label="Performance">
                    <div><b>{p.views.toLocaleString()}</b><small>views</small></div>
                    <div><b>{p.clicks.toLocaleString()}</b><small>clicks</small></div>
                    <div><b>{p.ctr}%</b><small>click rate</small></div>
                  </div>
                  <div className="pr-acts">
                    <Switch checked={!!+p.active} onChange={v => toggle(p, v)} aria-label={`${p.title} active`} />
                    <button className="icon-btn" title="Performance" aria-label={`Performance of ${p.title}`} onClick={() => setStats(p.id)}><Ic n="chart" /></button>
                    <button className="icon-btn" title="Edit" aria-label={`Edit ${p.title}`} onClick={() => setEdit(p)}><Ic n="edit" /></button>
                    <button className="icon-btn" title="Duplicate" aria-label={`Duplicate ${p.title}`} onClick={() => setEdit({ ...p, id: undefined, title: p.title + ' (copy)', active: 0 })}><Ic n="copy" /></button>
                    <button className="icon-btn del" title="Delete" aria-label={`Delete ${p.title}`} onClick={() => remove(p)}><Ic n="trash" /></button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      {edit && <Editor row={edit} onClose={() => setEdit(null)} onSaved={load} />}
      {stats && <Stats id={stats} onClose={() => setStats(null)} />}
    </>
  );
}
