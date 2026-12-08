import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../shared/icons';
import { track } from '../../shared/Carousel';
import { useReveal } from '../../shared/hooks';
import { PropertyCard } from '../components';
import { FILTER_KEYS, useListing } from '../PropertySearch';
import { BED_OPTS, Lookup, SORT_OPTS, TYPE_OPTS } from '../Lookup';
import { PageHero, useTitle } from './shared';

const TITLES = { sale: 'Properties for Sale', rent: 'Properties for Rent', airbnb: 'Airbnb & Short Stays', land: 'Land for Sale' };

export default function Properties() {
  const [params, setParams] = useSearchParams();
  const type = params.get('type') || '';
  useTitle(`${TITLES[type] || 'Our Properties'} in Accra | Leonards Homes`);
  const filters = Object.fromEntries(FILTER_KEYS.map(k => [k, params.get(k) || '']));
  const list = useListing(filters);
  const ref = useReveal([list.rows.length]);
  const [more, setMore] = useState(false);   // extra filters open on phones

  const set = (k, v) => {
    const q = new URLSearchParams(params);
    v ? q.set(k, v) : q.delete(k);
    q.delete('page');
    setParams(q, { replace: true });
    track('search', { [k]: v || 'any' });
  };
  const active = FILTER_KEYS.filter(k => params.get(k)).length;

  return (
    <div ref={ref}>
      <PageHero title={TITLES[type] || 'Our Properties'} crumb="Properties" text="Verified homes, apartments, land and short stays across Accra." />
      <div className="container">
        {/* The filter bar stays fixed under the header while the listings scroll */}
        <form className={`list-bar sticky glass${more ? ' more' : ''}`} onSubmit={e => { e.preventDefault(); set('q', new FormData(e.currentTarget).get('q')); }} role="search">
          <label className="field f-q"><span>Search</span><input name="q" key={params.get('q') || ''} defaultValue={params.get('q') || ''} placeholder="Area, title or feature" enterKeyHint="search" /></label>
          <Lookup className="field f-x" label="Type" anyLabel="All types" value={type} onChange={v => set('type', v)} options={TYPE_OPTS} />
          <Lookup className="field f-x" label="Location" anyLabel="Any location" value={params.get('location') || ''} onChange={v => set('location', v)} options={list.locations} />
          <Lookup className="field f-x" label="Bedrooms" anyLabel="Any" value={params.get('beds') || ''} onChange={v => set('beds', v)} options={BED_OPTS} />
          <Lookup className="field f-x" label="Sort" anyLabel="Recommended" value={params.get('sort') || ''} onChange={v => set('sort', v)} options={SORT_OPTS} />
          <button className="btn btn-primary f-go" type="submit"><Icon name="search" />Search</button>
          <button className="btn btn-outline f-toggle" type="button" aria-expanded={more} onClick={() => setMore(m => !m)}>
            <Icon name="filter" />Filters{active > 0 ? ` (${active})` : ''}</button>
        </form>
        <div className="list-meta" aria-live="polite">
          <span>{list.loading ? 'Loading…' : `Showing ${list.rows.length} of ${list.total} propert${list.total === 1 ? 'y' : 'ies'}`}</span>
          {active > 0 && <button type="button" className="link-btn" onClick={() => setParams({})}>Clear filters</button>}
        </div>
        {list.loading && !list.rows.length
          ? <div className="grid-3">{[0, 1, 2, 3, 4, 5].map(i => <div className="skeleton" key={i} />)}</div>
          : list.rows.length ? <div className="grid-3">{list.rows.map(p => <PropertyCard key={p.id} p={p} />)}</div>
            : <p className="empty">No properties match these filters. Try removing one, or <a href="#" onClick={e => { e.preventDefault(); setParams({}); }}>see all properties</a>.</p>}
        {list.hasMore && (
          <div className="load-more">
            <p className="muted">You've seen {list.rows.length} of {list.total}</p>
            <div className="progress" aria-hidden="true"><i style={{ width: `${Math.round(list.rows.length / list.total * 100)}%` }} /></div>
            <div className="lm-btns">
              <button type="button" className="btn btn-primary" onClick={list.loadMore} disabled={list.more}>{list.more ? 'Loading…' : `Load ${Math.min(6, list.total - list.rows.length)} more`}</button>
              <button type="button" className="btn btn-outline" onClick={list.showAll} disabled={list.more}>Show all {list.total}</button>
            </div>
          </div>
        )}
        <div style={{ height: 80 }} />
      </div>
    </div>
  );
}
