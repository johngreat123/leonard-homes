/*
 * Property search used by the "Properties" menu dropdown (desktop), the mobile menu, and the Properties page.
 *  - 6 results at a time, "Load more" adds 6, "Show all" loads every match
 *  - the search inputs stay fixed; only the results area scrolls
 *  - results update live when a property is sold / hidden (public real-time stream)
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../shared/icons';
import { asset, get, money, STATUS_LABEL, TYPE_LABEL } from '../shared/api';
import { track } from '../shared/Carousel';
import { useDialog } from '../shared/hooks';
import { useSite } from './SiteContext';
import { BED_OPTS, Lookup, PRICE_OPTS, TYPE_OPTS } from './Lookup';

export const PER_PAGE = 6;
export const FILTER_KEYS = ['q', 'type', 'location', 'beds', 'max', 'sort'];
const clean = f => Object.fromEntries(Object.entries(f).filter(([k, v]) => FILTER_KEYS.includes(k) && v !== '' && v != null));
export const toQuery = f => new URLSearchParams(clean(f)).toString();

/** Load listings page by page for a set of filters. */
export function useListing(filters, { delay = 0 } = {}) {
  const { on, contentVersion } = useSite();
  const key = toQuery(filters);
  const [st, setSt] = useState({ rows: [], total: 0, page: 1, hasMore: false, loading: true, more: false, all: false, locations: [] });
  const req = useRef(0);

  const fetchPage = useCallback(async (page, perPage, append) => {
    const id = ++req.current;
    setSt(s => ({ ...s, loading: !append, more: append }));
    try {
      const d = await get(`properties?${key}${key ? '&' : ''}page=${page}&per_page=${perPage}`);
      if (id !== req.current) return;
      setSt(s => ({
        rows: append ? [...s.rows, ...d.rows.filter(r => !s.rows.some(x => x.id === r.id))] : d.rows,
        total: d.total, page, hasMore: !!d.has_more, loading: false, more: false, all: perPage === 'all', locations: d.locations || s.locations,
      }));
    } catch (e) {
      if (id === req.current) setSt(s => ({ ...s, loading: false, more: false }));
    }
  }, [key]);

  useEffect(() => {
    const t = setTimeout(() => fetchPage(1, PER_PAGE, false), delay);
    return () => clearTimeout(t);
  }, [key, contentVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => on('property_status', d => setSt(s => ({
    ...s, rows: s.rows.map(p => p.id === d.id ? { ...p, status: d.status } : p).filter(p => p.status !== 'hidden'),
  }))), [on]);

  return {
    ...st,
    loadMore: () => { track('load_more', { page: st.page + 1 }); fetchPage(st.page + 1, PER_PAGE, true); },
    showAll: () => { track('show_all', {}); fetchPage(1, 'all', false); },
  };
}

/** Compact result card for the dropdown / mobile menu. */
function MiniCard({ p, onPick }) {
  return (
    <Link to={`/property/${p.id}`} className={`sp-card${['sold', 'rented'].includes(p.status) ? ' is-closed' : ''}`} onClick={onPick} data-track="click_property_card">
      <span className="sp-img">
        <img src={asset(p.cover_thumb || p.cover)} alt="" loading="lazy" decoding="async" width="400" height="300" />
        <span className={`badge ${p.type}`}>{TYPE_LABEL[p.type] || p.type}</span>
        {p.status !== 'available' && <span className={`status-ribbon ${p.status}`}>{STATUS_LABEL[p.status]}</span>}
      </span>
      <span className="sp-info">
        <b>{p.title}</b>
        {p.location && <span className="sp-loc"><Icon name="pin" size={14} />{p.location}</span>}
        <span className="sp-meta">
          <strong>{money(p.price, p.type)}</strong>
          {p.beds && <span><Icon name="bed" size={14} />{p.beds}</span>}
          {p.baths && <span><Icon name="bath" size={14} />{p.baths}</span>}
        </span>
      </span>
    </Link>
  );
}

/** Search inputs (fixed) + scrollable results. Used in the header dropdown and the mobile menu. */
export function SearchPanel({ links = [], onNavigate, compact = false, sheet = false, autoFocus = false }) {
  const [f, setF] = useState({ q: '', type: '', location: '', beds: '', max: '' });
  const list = useListing(f, { delay: 250 });
  const input = useRef(null);
  useEffect(() => { if (autoFocus) setTimeout(() => input.current?.focus(), 60); }, [autoFocus]);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const qs = toQuery(f);
  return (
    <div className={`sp${compact ? ' compact' : ''}${sheet ? ' sheet' : ''}`}>
      <form className="sp-form" role="search" onSubmit={e => { e.preventDefault(); track('search', clean(f)); }}>
        <label className="sp-q"><Icon name="search" /><span className="sr-only">Search properties</span>
          <input ref={input} value={f.q} onChange={e => set('q', e.target.value)} placeholder="Search area, title or feature…" enterKeyHint="search" /></label>
        <Lookup hideLabel label="Type" icon="home" anyLabel="All types" value={f.type} onChange={v => set('type', v)} options={TYPE_OPTS} />
        <Lookup hideLabel label="Location" icon="pin" anyLabel="Any location" value={f.location} onChange={v => set('location', v)} options={list.locations} />
        <Lookup hideLabel label="Bedrooms" icon="bed" anyLabel="Any beds" value={f.beds} onChange={v => set('beds', v)} options={BED_OPTS} />
        <Lookup hideLabel label="Price" icon="wallet" anyLabel="Any price" value={f.max} onChange={v => set('max', v)} options={PRICE_OPTS} />
      </form>
      {Object.values(f).some(Boolean) && (
        <div className="sp-chips">
          {f.type && <button type="button" onClick={() => set('type', '')}>{TYPE_OPTS.find(o => o.value === f.type)?.label} ×</button>}
          {f.location && <button type="button" onClick={() => set('location', '')}>{f.location} ×</button>}
          {f.beds && <button type="button" onClick={() => set('beds', '')}>{f.beds}+ beds ×</button>}
          {f.max && <button type="button" onClick={() => set('max', '')}>{PRICE_OPTS.find(o => o.value === f.max)?.label} ×</button>}
          <button type="button" className="clear" onClick={() => setF({ q: '', type: '', location: '', beds: '', max: '' })}>Clear all</button>
        </div>
      )}
      {links.length > 0 && (
        <div className="sp-links">{links.map((l, i) => l.href?.startsWith('/') && !l.new_tab
          ? <Link key={i} to={l.href} onClick={onNavigate}>{l.label}</Link>
          : <a key={i} href={l.href} {...(l.new_tab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{l.label}</a>)}</div>
      )}
      <div className="sp-status" aria-live="polite">
        {list.loading ? 'Searching…' : `${list.total} propert${list.total === 1 ? 'y' : 'ies'} found`}
        <Link to={`/properties${qs ? '?' + qs : ''}`} onClick={onNavigate} className="sp-all">Open full results <Icon name="right" size={14} /></Link>
      </div>
      <div className="sp-results" tabIndex={-1}>
        {list.loading && !list.rows.length
          ? <div className="sp-grid">{Array.from({ length: compact || sheet ? 3 : 6 }, (_, i) => <div key={i} className="sp-card skeleton" />)}</div>
          : list.rows.length
            ? <div className="sp-grid">{list.rows.map(p => <MiniCard key={p.id} p={p} onPick={onNavigate} />)}</div>
            : <p className="empty">No properties match. Try another area or type.</p>}
        {list.hasMore && (
          <div className="sp-more">
            <button type="button" className="btn btn-primary" onClick={list.loadMore} disabled={list.more}>{list.more ? 'Loading…' : `Load ${Math.min(PER_PAGE, list.total - list.rows.length)} more`}</button>
            <button type="button" className="btn btn-outline" onClick={list.showAll} disabled={list.more}>Show all {list.total}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Phones / tablets: "Properties" opens this full-screen popup (fixed search + lookups, scrolling results). */
export function SearchSheet() {
  const { search, closeSearch } = useSite();
  const ref = useDialog(!!search, closeSearch);
  if (!search) return null;
  return (
    <div className="ss-wrap" onMouseDown={e => e.target === e.currentTarget && closeSearch()}>
      <div className="ss" ref={ref} role="dialog" aria-modal="true" aria-labelledby="ss-title">
        <div className="ss-head">
          <span className="ss-grab" aria-hidden="true" />
          <div><h2 id="ss-title">Find a property</h2><p>Search by area, type, bedrooms or price</p></div>
          <button type="button" className="ss-close" onClick={closeSearch} aria-label="Close search">×</button>
        </div>
        <SearchPanel sheet links={search.links || []} onNavigate={closeSearch} autoFocus={false} />
      </div>
    </div>
  );
}