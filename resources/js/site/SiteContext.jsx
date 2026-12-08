/*
 * Site-wide data: settings + menus (cached in localStorage for an instant first paint),
 * the public real-time stream, and helpers for opening the Book-a-Tour modal and the lightbox.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BASE, get, setCsrf } from '../shared/api';
import { createRealtime } from '../shared/realtime';

const Ctx = createContext(null);
export const useSite = () => useContext(Ctx);

const CACHE_KEY = 'lh_site_v1';
const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || null; } catch (e) { return null; } };
const writeCache = d => { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ settings: d.settings, menus: d.menus, appearance: d.appearance })); } catch (e) { /* private mode */ } };

export const isPreview = () => location.pathname.replace(BASE, '') === '/preview';

export function SiteProvider({ children }) {
  const [site, setSite] = useState(() => readCache() || { settings: {}, menus: {}, appearance: {} });
  const [contentVersion, setContentVersion] = useState(0);
  const [tour, setTour] = useState(null);          // { property } when the modal is open
  const [enquiry, setEnquiry] = useState(null);    // { property } when the enquiry popup is open
  const [lightbox, setLightbox] = useState(null);  // { images, index }
  const [search, setSearch] = useState(null);      // { links } when the phone search popup is open
  const [notice, setNotice] = useState('');
  const [previewMenus, setPreviewMenus] = useState(null);
  // Created immediately (so pages can subscribe during their first render), started after load
  const [rtInst] = useState(() => isPreview() ? null : createRealtime({ stream: 'stream/public', poll: 'events/public',
    channels: ['property_status', 'content_updated', 'menu_updated', 'page_updated', 'appearance_updated', 'visitors'] }));

  const load = useCallback(async () => {
    try {
      const d = await get('site');
      setCsrf(d.csrf);
      setSite(d);
      writeCache(d);
    } catch (e) { /* keep cached copy */ }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Live updates for everyone on the website (non-personal events only)
  useEffect(() => {
    const r = rtInst;
    if (!r) return;
    const offs = [
      r.on('menu_updated', () => load()),
      r.on('content_updated', d => { if (d.entity === 'settings') load(); setContentVersion(v => v + 1); }),
      r.on('appearance_updated', d => {
        const link = document.getElementById('lh-appearance');
        if (link) link.href = link.href.replace(/\?v=\d+/, '') + '?v=' + d.version;
        load();
      }),
    ];
    // Start the stream after the page has loaded, so it never delays first paint
    const t = setTimeout(() => r.start(), 1500);
    return () => { clearTimeout(t); offs.forEach(f => f()); r.stop(); };
  }, [load, rtInst]);

  const flash = useCallback(msg => { setNotice(msg); setTimeout(() => setNotice(''), 4000); }, []);

  const value = useMemo(() => ({
    ...site,
    menus: previewMenus || site.menus,
    setPreviewMenus,
    contentVersion,
    realtime: rtInst,
    on: (ch, fn) => rtInst ? rtInst.on(ch, fn) : () => {},
    openTour: property => setTour({ property: property || null }),
    closeTour: () => setTour(null),
    tour,
    openEnquiry: property => setEnquiry({ property: property || null }),
    closeEnquiry: () => setEnquiry(null),
    enquiry,
    openLightbox: (images, index = 0) => setLightbox({ images, index }),
    closeLightbox: () => setLightbox(null),
    lightbox,
    search,
    openSearch: (links = []) => setSearch({ links }),
    closeSearch: () => setSearch(null),
    notice, flash,
    reload: load,
  }), [site, previewMenus, contentVersion, tour, enquiry, lightbox, search, notice, flash, load, rtInst]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Fetch JSON from the API and refetch when the site content changes (live updates). */
export function useApi(path, { live = true } = {}) {
  const { contentVersion } = useSite();
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const first = useRef(true);
  useEffect(() => {
    if (!path) return;
    const ctl = new AbortController();
    if (first.current) setState(s => ({ ...s, loading: true }));
    get(path, { signal: ctl.signal })
      .then(data => setState({ data, error: null, loading: false }))
      .catch(e => e.name !== 'AbortError' && setState({ data: null, error: e, loading: false }));
    first.current = false;
    return () => ctl.abort();
  }, [path, live ? contentVersion : 0]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { first.current = true; }, [path]);
  return state;
}
