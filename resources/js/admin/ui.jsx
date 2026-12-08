/* Admin icons + lightweight SVG/CSS charts (no chart library). */
import { useMemo } from 'react';

const I = {
  dash: <><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="16" width="7" height="5" rx="2" /></>,
  chart: <><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 6-7" /></>,
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  inbox: <><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  city: <path d="M3 21h18M5 21V8h6v13M13 21V3h6v18" />,
  grid: <><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></>,
  users: <><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0M17 3.5a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  tool: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />,
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  cog: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  edit: <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />,
  trash: <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />,
  trend: <path d="M3 17l6-6 4 4 8-8M14 7h7v7" />,
  check: <path d="M5 12l5 5L20 7" />,
  x: <path d="M18 6L6 18M6 6l12 12" />,
  image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></>,
  video: <><rect x="2" y="5" width="15" height="14" rx="2" /><path d="M17 10l5-3v10l-5-3z" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h10" />,
  palette: <><circle cx="13.5" cy="6.5" r="1.5" /><circle cx="17.5" cy="10.5" r="1.5" /><circle cx="8.5" cy="7.5" r="1.5" /><circle cx="6.5" cy="12.5" r="1.5" /><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2A5.4 5.4 0 0 0 22 11c0-5-4.5-9-10-9z" /></>,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeoff: <><path d="M17.9 17.9A10 10 0 0 1 12 19c-6.4 0-10-7-10-7a18 18 0 0 1 5.1-5.9M9.9 4.2A9 9 0 0 1 12 4c6.4 0 10 7 10 7a18 18 0 0 1-2.2 3.2M1 1l22 22" /><path d="M14.1 14.1a3 3 0 0 1-4.2-4.2" /></>,
  copy: <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  ext: <path d="M14 3h7v7M10 14L21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" />,
  drag: <><circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" /></>,
  upload: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5M12 3v12" /></>,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5M12 15V3" /></>,
  refresh: <><path d="M23 4v6h-6M1 20v-6h6" /><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></>,
  bellOff: <><path d="M13.7 21a2 2 0 0 1-3.4 0M18.6 13A17.9 17.9 0 0 1 18 8M6.3 6.3A5.9 5.9 0 0 0 6 8c0 7-3 9-3 9h14M18 8a6 6 0 0 0-9.3-5M1 1l22 22" /></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M11 18h2" /></>,
  desktop: <><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" /></>,
  tablet: <><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M11 18h2" /></>,
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  right: <path d="M9 18l6-6-6-6" />,
  left: <path d="M15 18l-6-6 6-6" />,
  logout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
  key: <><circle cx="8" cy="15" r="4" /><path d="M10.8 12.2L20 3M17 6l3 3" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  monitor: <><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" /></>,
  wallet: <><path d="M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2" /><path d="M14 9h7v6h-7a3 3 0 0 1 0-6z" /></>,
  swap: <path d="M7 16V4M3 8l4-4 4 4M17 8v12M21 16l-4 4-4-4" />,
  map: <><path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z" /><path d="M9 4v13M15 7v13" /></>,
  text: <path d="M4 7V4h16v3M9 20h6M12 4v16" />,
  help: <><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h0" /></>,
  space: <path d="M3 12h18M8 8l-4 4 4 4M16 8l4 4-4 4" />,
  mail: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M22 6l-10 7L2 6" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  hash: <path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18" />,
  link: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  send: <><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4z" /></>,
  megaphone: <><path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z" /><path d="M16 8a5 5 0 0 1 0 8" /><path d="M19 5a9 9 0 0 1 0 14" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  flag: <path d="M5 21V4M5 4h12l-2.5 4.5L17 13H5" />,
  sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />,
  call: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />,
};
export const Ic = ({ n, className = 'i', ...r }) => <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...r}>{I[n] || I.home}</svg>;

/* ---------- Table search ---------- */
/** True when every word of the search appears somewhere in the row's plain values (case-insensitive). */
export const matchRow = (row, s) => {
  const words = String(s || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = Object.values(row || {}).filter(v => v !== null && v !== undefined && typeof v !== 'object').join(' ').toLowerCase().replace(/_/g, ' ');
  return words.every(w => hay.includes(w));
};

/** Search box for the header of a data table. */
export function TableSearch({ value, onChange, placeholder = 'Search…', label }) {
  return (
    <label className="tsearch">
      <Ic n="search" />
      <input type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label || placeholder.replace('…', '')}
        onKeyDown={e => { if (e.key === 'Escape' && value) { e.stopPropagation(); onChange(''); } }} />
      {value && <button type="button" className="tsearch-x" onClick={() => onChange('')} aria-label="Clear search" title="Clear"><Ic n="x" /></button>}
    </label>
  );
}

/* ---------- Charts ---------- */
export function Bars({ data, label = 'm', value = 'n', alt }) {
  const max = Math.max(1, ...data.map(d => +d[value] || 0), ...(alt ? data.map(d => +d[alt] || 0) : []));
  if (!data.length) return <p className="muted small">No data yet.</p>;
  return (
    <div className="bars" role="img" aria-label={data.map(d => `${d[label]}: ${d[value]}`).join(', ')}>
      {data.map((d, i) => (
        <div className="bar" key={i}>
          <div style={{ display: 'flex', gap: 3, alignItems: 'flex-end', height: '100%', width: '100%', justifyContent: 'center' }}>
            <i data-v={d[value]} style={{ height: `${Math.max(3, (+d[value] || 0) / max * 100)}%` }} />
            {alt && <i className="alt" data-v={d[alt]} style={{ height: `${Math.max(3, (+d[alt] || 0) / max * 100)}%` }} />}
          </div>
          <small>{d[label]}</small>
        </div>
      ))}
    </div>
  );
}

export function HBars({ data, label = 'label', value = 'n', highlight, limit = 10, fmt = v => v }) {
  const rows = data.slice(0, limit);
  const max = Math.max(1, ...rows.map(d => +d[value] || 0));
  if (!rows.length) return <p className="muted small">No data for this period.</p>;
  return (
    <div className="hbars">
      {rows.map((d, i) => (
        <div className={`hbar${highlight?.(d) ? ' hl' : ''}`} key={i} title={`${d[label]}: ${d[value]}`}>
          <span>{d[label] || 'Unknown'}</span>
          <div className="track"><i style={{ width: `${(+d[value] || 0) / max * 100}%` }} /></div>
          <b>{fmt(d[value])}</b>
        </div>
      ))}
    </div>
  );
}

export function LineChart({ data, a = 'visitors', b = 'pageviews', x = 'd' }) {
  const W = 640, H = 220, P = 30;
  const { pa, pb, area, max, ticks } = useMemo(() => {
    const max = Math.max(1, ...data.map(d => Math.max(+d[a] || 0, +d[b] || 0)));
    const sx = i => P + (data.length < 2 ? 0 : i * (W - P * 2) / (data.length - 1));
    const sy = v => H - P - (v / max) * (H - P * 2);
    const path = k => data.map((d, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(+d[k] || 0).toFixed(1)}`).join(' ');
    const pa = path(a);
    const area = data.length ? `${pa} L${sx(data.length - 1)},${H - P} L${sx(0)},${H - P} Z` : '';
    const step = Math.max(1, Math.ceil(data.length / 7));
    const ticks = data.map((d, i) => ({ i, x: sx(i), t: String(d[x]).slice(-5) })).filter(t => t.i % step === 0);
    return { pa, pb: path(b), area, max, ticks };
  }, [data, a, b, x]);
  if (!data.length) return <p className="muted small">No data yet.</p>;
  return (
    <svg className="line-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${a} and ${b} over time`}>
      <defs><linearGradient id="lhArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#38bdf8" stopOpacity=".35" /><stop offset="1" stopColor="#38bdf8" stopOpacity="0" /></linearGradient></defs>
      {[0, .25, .5, .75, 1].map(f => <line key={f} className="grid" x1={P} x2={W - P} y1={P + f * (H - P * 2)} y2={P + f * (H - P * 2)} />)}
      <text x={4} y={P + 4}>{max}</text>
      <path className="area" d={area} />
      <path className="b" d={pb} />
      <path className="a" d={pa} />
      {ticks.map(t => <text key={t.i} x={t.x} y={H - 8} textAnchor="middle">{t.t}</text>)}
    </svg>
  );
}

export function Donut({ data, label = 'label', value = 'n', total }) {
  const colors = ['#1f7aa6', '#38bdf8', '#2b30a6', '#88d6f9', '#0c2d48', '#93c5fd', '#6366f1'];
  const sum = data.reduce((s, d) => s + (+d[value] || 0), 0) || 1;
  let acc = 0;
  const stops = data.map((d, i) => { const a = acc; acc += (+d[value] || 0) / sum * 360; return `${colors[i % colors.length]} ${a}deg ${acc}deg`; }).join(',') || '#e3e7f5 0deg 360deg';
  return (
    <div className="donut-wrap">
      <div className="donut" style={{ background: `conic-gradient(${stops})` }} role="img" aria-label={data.map(d => `${d[label]}: ${d[value]}`).join(', ')}><b>{total ?? sum}</b></div>
      <ul className="legend" style={{ display: 'grid' }}>{data.map((d, i) => <li key={i}><i style={{ background: colors[i % colors.length] }} />{d[label] || 'Other'} <b>{d[value]}</b></li>)}</ul>
    </div>
  );
}

export function Kpi({ icon, value, label, prev, fmt = v => v, invert }) {
  let delta = null;
  if (prev !== undefined && prev !== null) {
    const p = +prev, c = +value;
    const pct = p ? Math.round((c - p) / p * 100) : (c ? 100 : 0);
    const good = invert ? pct <= 0 : pct >= 0;
    delta = <span className={`delta ${good ? 'up' : 'down'}`} title={`Previous period: ${fmt(p)}`}>{pct >= 0 ? '▲' : '▼'} {Math.abs(pct)}%</span>;
  }
  return <div className="card kpi"><div className="ic"><Ic n={icon} /></div><b>{fmt(value)}{delta}</b><span>{label}</span></div>;
}
