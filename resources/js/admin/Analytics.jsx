/* Analytics (Phase 5): consent-based visitor analytics with live visitors and CSV export. */
import { useEffect, useState } from 'react';
import { BASE, ago, get } from '../shared/api';
import { Bars, HBars, Kpi, LineChart, TableSearch, matchRow } from './ui';
import Loading from './Loading';
import { Ic } from './ui';
import { useLive } from './context';

const RANGES = [['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['custom', 'Custom']];
const dur = s => { s = +s || 0; return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`; };
const CLICK = { click_whatsapp: 'WhatsApp', click_phone: 'Phone', click_book_tour: 'Book a Tour', click_enquire: 'Enquire', click_property_card: 'Property card', click_share: 'Share', click_copy_link: 'Copy link', form_submit: 'Form sent', page_view: 'Page view' };

function Table({ rows, cols, limit = 0, empty = 'No data for this period.' }) {
  const [q, setQ] = useState('');
  if (!rows?.length) return <p className="muted small">{empty}</p>;
  // Search looks through every row; without a search only the first `limit` rows are shown
  const found = rows.filter(r => matchRow(r, q));
  const list = limit && !q ? found.slice(0, limit) : found;
  return (
    <>
      <div className="table-search-row"><TableSearch value={q} onChange={setQ} placeholder="Search this table…" /></div>
      {!list.length ? <p className="muted small">Nothing matches “{q}”.</p> : (
        <div className="table-wrap"><table className="stack">
          <thead><tr>{cols.map(([h]) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{list.map((r, i) => <tr key={i}>{cols.map(([h, f]) => <td key={h} data-label={h}>{typeof f === 'function' ? f(r) : r[f] ?? '—'}</td>)}</tr>)}</tbody>
        </table></div>
      )}
    </>
  );
}

function Panel({ title, sub, exportKey, q, children }) {
  return (
    <div className="card panel">
      <div className="panel-head"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
        {exportKey && <a className="btn btn-outline btn-sm" href={`${BASE}/api/admin/analytics/export?table=${exportKey}&${q}`} download><Ic n="download" />CSV</a>}</div>
      {children}
    </div>
  );
}

export default function Analytics() {
  const [range, setRange] = useState('30');
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [live, setLive] = useState(null);
  const q = range === 'custom' ? `range=custom&from=${from}&to=${to}` : `range=${range}`;
  useEffect(() => {
    if (range === 'custom' && (!from || !to)) return;
    setErr(''); get('admin/analytics?' + q).then(r => { setD(r); setLive({ live: r.live, feed: r.feed }); }).catch(e => setErr(e.message));
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  // Live visitors + live page views/clicks feed
  useEffect(() => { const t = setInterval(() => !document.hidden && get('admin/analytics/live').then(setLive).catch(() => {}), 30000); return () => clearInterval(t); }, []);
  useLive('analytics', p => setLive(l => l && ({
    live: l.live,
    feed: [...(p.events || []).map(e => ({ ...e, city: p.city, country: p.country, created_at: new Date().toISOString(), fresh: true })), ...l.feed].slice(0, 30),
  })));
  useLive('analytics', () => get('admin/analytics/live').then(r => setLive(l => ({ ...r, feed: l?.feed || r.feed }))).catch(() => {}));

  return (
    <>
      <div className="card panel" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="seg" role="group" aria-label="Date range">{RANGES.map(([k, l]) => <button key={k} aria-pressed={range === k} onClick={() => setRange(k)}>{l}</button>)}</div>
        {range === 'custom' && <><input type="date" value={from} onChange={e => setFrom(e.target.value)} aria-label="From" style={{ minHeight: 38, borderRadius: 10, border: '1px solid var(--line)', padding: '0 8px' }} /><span>to</span><input type="date" value={to} onChange={e => setTo(e.target.value)} aria-label="To" style={{ minHeight: 38, borderRadius: 10, border: '1px solid var(--line)', padding: '0 8px' }} /></>}
        <span className="grow" style={{ flex: 1 }} />
        <span className="live on"><i />{live?.live ?? 0} live visitor{live?.live === 1 ? '' : 's'} (last 5 min)</span>
      </div>
      {err && <div className="note bad">{err}</div>}
      {d && !d.geo_enabled && <div className="note">Location lookup is off. Run <code>php artisan lh:geoip --backfill</code> once in the site folder: it downloads the free location database (refreshed monthly). Until then, locations show as "Unknown".</div>}
      {!d ? <Loading kpis /> : (
        <>
          <div className="kpis">
            <Kpi icon="users" value={d.kpi.visitors} prev={d.prev.visitors} label="Visitors" />
            <Kpi icon="trend" value={d.kpi.sessions} prev={d.prev.sessions} label="Sessions" />
            <Kpi icon="file" value={d.kpi.pageviews} prev={d.prev.pageviews} label="Page views" />
            <Kpi icon="clock" value={d.kpi.avg_time} prev={d.prev.avg_time} fmt={dur} label="Avg. time on site" />
          </div>
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(2,1fr)' }}>
            <Kpi icon="right" value={d.kpi.bounce} prev={d.prev.bounce} fmt={v => `${v}%`} invert label="Bounce rate (one-page visits)" />
            <Kpi icon="eye" value={live?.live ?? d.live} label="Live visitors now" />
          </div>

          <div className="grid-2">
            <Panel title="Visitors & page views" sub={`${d.range.from} to ${d.range.to}`} exportKey="series" q={q}>
              <LineChart data={d.series} />
              <ul className="legend"><li><i style={{ background: '#1f7aa6' }} />Visitors</li><li><i style={{ background: '#2b30a6' }} />Page views</li></ul>
            </Panel>
            <Panel title="Live feed" sub="Page views and clicks in the last 30 minutes">
              <div style={{ maxHeight: 280, overflow: 'auto', display: 'grid', gap: 6 }} aria-live="polite">
                {(live?.feed || []).map((e, i) => (
                  <div key={i} className={e.fresh ? 'flash' : ''} style={{ display: 'flex', gap: 8, fontSize: '.84rem', padding: '6px 8px', borderRadius: 10 }}>
                    <span className={`tag ${e.name === 'page_view' ? '' : 'ok'}`}>{CLICK[e.name] || e.name}</span>
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.page}</span>
                    <span className="muted">{e.city !== 'Unknown' ? e.city : e.country} · {ago(e.created_at)}</span>
                  </div>
                ))}
                {!live?.feed?.length && <p className="muted small">No activity in the last 30 minutes.</p>}
              </div>
            </Panel>
          </div>

          <div className="grid-2 even">
            <Panel title="Visitors by country" exportKey="countries" q={q}><HBars data={d.countries} value="visitors" highlight={r => r.code === 'GH'} /></Panel>
            <Panel title="Ghana regions" sub="Visitors from Ghana, by region" exportKey="ghana_regions" q={q}><HBars data={d.ghana_regions} value="visitors" highlight={() => true} /></Panel>
          </div>
          <Panel title="Top cities" exportKey="cities" q={q}><Table rows={d.cities} cols={[['City', 'city'], ['Region', 'region'], ['Country', 'country'], ['Visitors', 'visitors']]} />
            {d.geo_source === 'DB-IP' && <p className="muted small" style={{ marginTop: 10 }}>Locations are approximate. <a href="https://db-ip.com" target="_blank" rel="noopener"><u>IP Geolocation by DB-IP</u></a> (CC BY 4.0), looked up on our own server.</p>}
            {d.geo_source === 'MaxMind GeoLite2' && <p className="muted small" style={{ marginTop: 10 }}>Locations are approximate. This product includes GeoLite2 data created by MaxMind, available from <a href="https://www.maxmind.com" target="_blank" rel="noopener"><u>maxmind.com</u></a>.</p>}
          </Panel>

          <div className="grid-2 even">
            <Panel title="Top pages" exportKey="pages" q={q}><Table rows={d.pages} limit={12} cols={[['Page', r => <span className="t">{r.page}</span>], ['Views', 'views'], ['Avg. time', r => dur(r.avg_time)], ['Avg. scroll', r => r.avg_scroll ? r.avg_scroll + '%' : '—']]} /></Panel>
            <Panel title="Clicks by type" exportKey="clicks" q={q}><Bars data={d.clicks.map(c => ({ m: CLICK[c.label] || c.label, n: c.clicks }))} /></Panel>
          </div>

          <Panel title="Property funnel" sub="Views → enquiries → tour bookings, per property" exportKey="funnel" q={q}>
            <Table rows={d.funnel} cols={[['Property', r => <a className="t" href={`${BASE}/property/${r.id}`} target="_blank" rel="noopener">{r.title}</a>],
              ['Funnel', r => <span className="funnel"><span>{r.views} views</span>→<span>{r.enquiries} enq.</span>→<span>{r.tours} tours</span></span>],
              ['Conversion', r => r.conversion !== null ? r.conversion + '%' : '—']]} />
          </Panel>
          <Panel title="Top properties" exportKey="properties" q={q}><HBars data={d.properties} label="title" value="views" /></Panel>

          <div className="grid-2 even">
            <Panel title="Traffic sources" sub="UTM source, or the website that linked here" exportKey="sources" q={q}><HBars data={d.sources} label="source" value="sessions" /></Panel>
            <Panel title="Campaigns (UTM)" sub="Which social posts bring leads" exportKey="campaigns" q={q}>
              <Table rows={d.campaigns} empty="No tagged campaigns yet. Add ?utm_source=facebook&utm_campaign=… to links in your posts."
                cols={[['Campaign', r => <><div className="t">{r.campaign}</div><div className="s">{r.source} / {r.medium || '—'}</div></>], ['Sessions', 'sessions'], ['Leads', r => <b>{r.leads}</b>], ['Rate', r => r.sessions ? Math.round(r.leads / r.sessions * 100) + '%' : '—']]} />
            </Panel>
          </div>
          <div className="grid-3">
            <Panel title="Devices" exportKey="devices" q={q}><HBars data={d.devices} value="sessions" /></Panel>
            <Panel title="Browsers" exportKey="browsers" q={q}><HBars data={d.browsers} value="sessions" /></Panel>
            <Panel title="Operating systems" exportKey="os" q={q}><HBars data={d.os} value="sessions" /></Panel>
          </div>
          <p className="muted small">Only visitors who accepted analytics cookies are counted. IP addresses are stored anonymised (last block zeroed) and locations are looked up on our own server.</p>
        </>
      )}
    </>
  );
}
