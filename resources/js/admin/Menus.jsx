/* Menu builder (Phase 6): drag-and-drop tree (2 levels), show/hide at every level, live header preview. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { BASE, get, post } from '../shared/api';
import { Fld, Switch, confirmDialog, useSortable, useToast } from '../shared/ui';
import Loading from './Loading';
import { Ic } from './ui';
import { useLive } from './context';

const LEGAL = ['privacy', 'cookies', 'terms'];
const LOC = { header: 'Main menu (desktop)', mobile: 'Mobile menu', footer_1: 'Footer column 1', footer_2: 'Footer column 2' };
const key = () => 'n' + Math.random().toString(36).slice(2, 9);
const withKeys = items => items.map(i => ({ ...i, k: i.k || key(), visible: i.visible === undefined ? 1 : +i.visible, open_in_new_tab: +i.open_in_new_tab || 0, children: withKeys(i.children || []) }));
export const hrefOf = i => i.type === 'page' ? (LEGAL.includes(i.target_id) ? '/' + i.target_id : '/p/' + i.target_id)
  : i.type === 'property_category' ? '/properties?type=' + i.target_id
    : i.type === 'anchor' ? (i.url || '/').replace(/#.*$/, '') + '#' + i.target_id : i.url || '';
const validUrl = u => /^(https?:\/\/[^\s]+|\/[^\s]*|#[\w-]+|mailto:[^\s]+|tel:[^\s]+)$/i.test(u || '');

/* Tree helpers */
function removeNode(items, k) {
  let found = null;
  const walk = list => list.filter(n => { if (n.k === k) { found = n; return false; } n.children = walk(n.children || []); return true; });
  const out = walk(structuredClone(items));
  return [out, found];
}
function insertNode(items, node, targetK, pos) {
  const out = structuredClone(items);
  const ti = out.findIndex(n => n.k === targetK);
  if (ti >= 0) {     // target is a main item
    if (pos === 'inside') { out[ti].children.push(node); return out; }
    out.splice(pos === 'after' ? ti + 1 : ti, 0, node); return out;
  }
  for (const p of out) {   // target is a submenu item
    const ci = p.children.findIndex(n => n.k === targetK);
    if (ci >= 0) {
      if (node.children?.length) {   // would become 3 levels: place next to the parent instead
        const pi = out.indexOf(p); out.splice(pos === 'before' ? pi : pi + 1, 0, node); return out;
      }
      p.children.splice(pos === 'after' ? ci + 1 : ci, 0, node); return out;
    }
  }
  return items;
}

function ItemEditor({ n, pages, categories, set }) {
  const page = pages.find(p => p.slug === n.target_id);
  return (
    <div className="medit">
      <Fld label="Label"><input value={n.label} onChange={e => set({ label: e.target.value })} maxLength={80} /></Fld>
      <Fld label="Link to"><select value={n.type} onChange={e => set({ type: e.target.value, target_id: '', url: e.target.value === 'anchor' ? '/' : '' })}>
        <option value="custom_url">Link (internal path or https://)</option><option value="page">A page</option><option value="property_category">Property category</option><option value="anchor">Section on a page (#anchor)</option></select></Fld>
      {n.type === 'page' && <Fld label="Page" hint={page && page.status !== 'published' ? 'This page is hidden, so the link will not show on the website.' : ''}>
        <select value={n.target_id || ''} onChange={e => set({ target_id: e.target.value })}><option value="">Choose a page…</option>{pages.map(p => <option key={p.slug} value={p.slug}>{p.title}{p.status !== 'published' ? ' (hidden)' : ''}</option>)}</select></Fld>}
      {n.type === 'property_category' && <Fld label="Category"><select value={n.target_id || ''} onChange={e => set({ target_id: e.target.value })}><option value="">Choose…</option>{categories.map(c => <option key={c} value={c}>{c}</option>)}</select></Fld>}
      {n.type === 'anchor' && <><Fld label="Page path"><input value={n.url || '/'} onChange={e => set({ url: e.target.value })} placeholder="/" /></Fld>
        <Fld label="Section ID"><input value={n.target_id || ''} onChange={e => set({ target_id: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '') })} placeholder="contact" /></Fld></>}
      {n.type === 'custom_url' && <Fld label="URL" hint={n.url && !validUrl(n.url) ? 'Use https://…, an internal path like /about, or #cookie-settings' : 'e.g. /about, /properties?type=sale, https://…'}>
        <input value={n.url || ''} onChange={e => set({ url: e.target.value })} aria-invalid={!!n.url && !validUrl(n.url)} /></Fld>}
      <Fld label="Style"><select value={n.style} onChange={e => set({ style: e.target.value })}><option value="link">Normal link</option><option value="button">Highlighted button</option><option value="search">Property search dropdown</option></select></Fld>
      <Fld label="Icon (optional)"><input value={n.icon || ''} onChange={e => set({ icon: e.target.value })} placeholder="e.g. home" /></Fld>
      <Switch checked={!!n.open_in_new_tab} onChange={v => set({ open_in_new_tab: v ? 1 : 0 })} label="Open in a new tab" />
    </div>
  );
}

function Preview({ items }) {
  const frame = useRef(null);
  const [device, setDevice] = useState('desktop');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const f = e => e.origin === location.origin && e.data?.type === 'lh-preview-ready' && setReady(true);
    addEventListener('message', f); return () => removeEventListener('message', f);
  }, []);
  const pub = useMemo(() => items.filter(i => i.visible).map(i => ({ label: i.label, href: hrefOf(i), new_tab: !!i.open_in_new_tab, style: i.style, icon: i.icon,
    children: i.children.filter(c => c.visible).map(c => ({ label: c.label, href: hrefOf(c), new_tab: !!c.open_in_new_tab, style: c.style })) })), [items]);
  useEffect(() => { if (ready) frame.current?.contentWindow?.postMessage({ type: 'lh-preview', kind: 'menu', items: pub, mobileOpen: device === 'mobile' }, location.origin); }, [pub, ready, device]);
  return (
    <div className="card panel">
      <div className="panel-head" style={{ marginBottom: 10 }}><div><h2>Live preview</h2><p>Shows your changes before you save</p></div>
        <div className="seg">{[['desktop', 'desktop'], ['mobile', 'phone']].map(([d, ic]) => <button key={d} aria-pressed={device === d} onClick={() => setDevice(d)} aria-label={d}><Ic n={ic} /></button>)}</div></div>
      <iframe ref={frame} title="Menu preview" src={`${BASE}/preview`} className={`preview-frame ${device === 'mobile' ? 'mobile' : ''}`} style={{ height: device === 'mobile' ? 640 : 380 }} />
    </div>
  );
}

export default function Menus() {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [cur, setCur] = useState(null);
  const [items, setItems] = useState([]);
  const [name, setName] = useState('');
  const [edit, setEdit] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const tree = useRef(null);

  const load = (keepId) => get('admin/menus').then(r => {
    setD(r);
    const m = r.menus.find(x => x.id === (keepId ?? cur?.id)) || r.menus[0];
    pick(m);
  });
  const pick = m => { if (!m) return; setCur(m); setItems(withKeys(m.items)); setName(m.name); setDirty(false); setEdit(null); };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('menus', d2 => { if (!dirty) load(cur?.id); else toast('Another staff member changed a menu. Save or reload to see it.', 'live'); }, [dirty, cur?.id]);

  const change = fn => { setItems(fn); setDirty(true); };
  const setNode = (k, v) => change(list => list.map(n => n.k === k ? { ...n, ...v } : { ...n, children: n.children.map(c => c.k === k ? { ...c, ...v } : c) }));
  const { start, cls } = useSortable({
    container: tree,
    allowInside: (dragK, overK) => { const over = items.find(n => n.k === overK); const drag = items.find(n => n.k === dragK); return !!over && !(drag?.children?.length) && dragK !== overK; },
    onDrop: (dragK, overK, pos) => change(list => { const [rest, node] = removeNode(list, dragK); return node ? insertNode(rest, node, overK, pos) : list; }),
  });

  const toggleVisible = async n => {
    const v = n.visible ? 0 : 1;
    setNode(n.k, { visible: v });
    if (n.id && !dirty) {
      try { await post(`admin/menu-items/${n.id}/visible`, { visible: !!v }); toast(v ? 'Shown on the website' : 'Hidden from the website'); setDirty(false); }
      catch (e) { toast(e.message, 'err'); }
    }
  };
  const toggleMenu = async () => {
    try { await post(`admin/menus/${cur.id}/visible`, { visible: !(+cur.visible) }); toast(+cur.visible ? 'Menu hidden' : 'Menu shown'); load(cur.id); } catch (e) { toast(e.message, 'err'); }
  };
  const save = async () => {
    for (const n of items.flatMap(i => [i, ...i.children])) {
      if (!n.label.trim()) return toast('Every item needs a label.', 'err');
      if (n.type === 'custom_url' && !validUrl(n.url)) { setEdit(n.k); return toast(`"${n.label}": enter a valid link (https://… or /path).`, 'err'); }
      if (n.type !== 'custom_url' && !n.target_id) { setEdit(n.k); return toast(`"${n.label}": choose where it links to.`, 'err'); }
    }
    setBusy(true);
    try { const r = await post(`admin/menus/${cur.id}`, { name, items }); setD(r); pick(r.menus.find(m => m.id === cur.id)); toast('Menu saved: live on the website now'); }
    catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const addItem = parentK => {
    const n = { k: key(), label: 'New link', type: 'custom_url', url: '/', target_id: '', style: 'link', visible: 1, open_in_new_tab: 0, icon: '', children: [] };
    change(list => parentK ? list.map(p => p.k === parentK ? { ...p, children: [...p.children, n] } : p) : [...list, n]);
    setEdit(n.k);
  };
  const removeIt = async k => { if (await confirmDialog({ title: 'Remove this menu item?', message: 'The item and its submenu links are removed from this menu. Nothing changes on the website until you press Save menu.', confirmLabel: 'Remove', danger: true })) change(list => removeNode(list, k)[0]); };
  const copyFromHeader = async () => { const h = d.menus.find(m => m.location === 'header'); if (h && await confirmDialog({ title: 'Copy the main menu?', message: 'This menu is replaced with a copy of the main (desktop) menu. You can still discard before saving.', confirmLabel: 'Replace with copy' })) change(() => withKeys(structuredClone(h.items).map(function strip(i) { delete i.id; delete i.k; i.children = (i.children || []).map(strip); return i; }))); };

  if (!d || !cur) return <Loading />;
  const TYPE_ICON = { page: 'file', property_category: 'home', anchor: 'hash', custom_url: 'link' };
  const TYPE_NAME = { page: 'Page', property_category: 'Category', anchor: 'Section', custom_url: 'Link' };
  const node = (n, child, last) => {
    const icon = n.style === 'search' ? 'search' : n.style === 'button' ? 'star' : TYPE_ICON[n.type] || 'link';
    return (
      <div key={n.k} data-sort-id={n.k} className={`mnode${child ? ' child' : ''}${last ? ' last' : ''}${n.visible ? '' : ' hidden-item'}${edit === n.k ? ' editing' : ''}${cls(n.k)}`}>
        <div className="mrow">
          <button type="button" className="handle" aria-label={`Drag ${n.label}`} title="Drag to reorder" onPointerDown={start(n.k)}><Ic n="drag" /></button>
          <span className={`mico ${n.style}`} title={n.style === 'search' ? 'Property search dropdown' : n.style === 'button' ? 'Highlighted button' : TYPE_NAME[n.type]}><Ic n={icon} /></span>
          <button type="button" className="lbl" onClick={() => setEdit(edit === n.k ? null : n.k)} aria-expanded={edit === n.k}>
            <span className="lt">{n.label || 'Untitled'}
              {n.style === 'button' && <em className="mbadge btn">Button</em>}
              {n.style === 'search' && <em className="mbadge search">Search</em>}
              {!n.visible && <em className="mbadge off">Hidden</em>}
              {!!n.open_in_new_tab && <em className="mbadge">New tab</em>}
              {!child && n.children.length > 0 && <em className="mbadge count">{n.children.length} link{n.children.length === 1 ? '' : 's'}</em>}
            </span>
            <small>{hrefOf(n) || 'No link yet'}</small>
          </button>
          <div className="macts">
            <button type="button" className={`icon-btn eye${n.visible ? '' : ' off'}`} onClick={() => toggleVisible(n)} aria-pressed={!!n.visible}
              aria-label={`${n.visible ? 'Hide' : 'Show'} ${n.label}`} title={n.visible ? 'Shown on the website: click to hide' : 'Hidden: click to show'}><Ic n={n.visible ? 'eye' : 'eyeoff'} /></button>
            {!child && <button type="button" className="icon-btn" onClick={() => addItem(n.k)} aria-label={`Add a submenu link under ${n.label}`} title="Add submenu link"><Ic n="plus" /></button>}
            <button type="button" className={`icon-btn${edit === n.k ? ' on' : ''}`} aria-label={`Edit ${n.label}`} aria-expanded={edit === n.k} title="Edit" onClick={() => setEdit(edit === n.k ? null : n.k)}><Ic n="edit" /></button>
            <button type="button" className="icon-btn del" aria-label={`Remove ${n.label}`} title="Remove" onClick={() => removeIt(n.k)}><Ic n="trash" /></button>
          </div>
        </div>
        {edit === n.k && <>
          <ItemEditor n={n} pages={d.pages} categories={d.categories} set={v => setNode(n.k, v)} />
          <div className="medit-foot"><button type="button" className="btn btn-primary btn-sm" onClick={() => setEdit(null)}><Ic n="check" />Done</button></div>
        </>}
      </div>
    );
  };
  const visibleCount = items.filter(i => i.visible).length;

  return (
    <>
      <div className="menu-tabs" role="tablist" aria-label="Menus">
        {d.menus.map(m => (
          <button key={m.id} className={`mtab${m.id === cur.id ? ' on' : ''}`} role="tab" aria-selected={m.id === cur.id} onClick={async () => m.id !== cur.id && (!dirty || await confirmDialog({ title: 'Discard unsaved changes?', message: `Your changes to "${cur.name}" have not been saved.`, confirmLabel: 'Discard changes', cancelLabel: 'Keep editing', danger: true })) && pick(m)}>
            <Ic n={m.location === 'header' ? 'desktop' : m.location === 'mobile' ? 'phone' : 'menu'} />
            <span><b>{LOC[m.location]}</b><small>{m.items.length} item{m.items.length === 1 ? '' : 's'}{!+m.visible ? ' · hidden' : ''}</small></span>
          </button>
        ))}
      </div>
      <div className="grid-2 menus-grid">
        <div className="card panel">
          <div className="panel-head">
            <div><h2>{LOC[cur.location]}</h2><p>{visibleCount} of {items.length} items shown · drag <Ic n="drag" style={{ width: 14, height: 14, verticalAlign: -2 }} /> to reorder, drop on the middle of an item to nest it</p></div>
            <Switch checked={!!+cur.visible} onChange={toggleMenu} label={+cur.visible ? 'Menu is live' : 'Menu hidden'} />
          </div>
          <Fld label={cur.location.startsWith('footer') ? 'Column heading' : 'Menu name (for staff)'}><input value={name} onChange={e => { setName(e.target.value); setDirty(true); }} /></Fld>
          <div className="mtree" ref={tree}>
            {items.length ? items.map(n => [node(n, false), ...n.children.map((c, i) => node(c, true, i === n.children.length - 1))])
              : <div className="empty" style={{ padding: 30 }}><Ic n="menu" />This menu is empty. Add the first item below.</div>}
          </div>
          <div className="madd">
            <button className="btn btn-outline" onClick={() => addItem(null)}><Ic n="plus" />Add menu item</button>
            {cur.location === 'mobile' && <button className="btn btn-ghost" onClick={copyFromHeader}><Ic n="copy" />Copy from main menu</button>}
          </div>
          <div className={`savebar${dirty ? ' show' : ''}`} role="status">
            <span><Ic n="edit" />Unsaved changes</span>
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => pick(d.menus.find(m => m.id === cur.id))}>Discard</button>
            <button className="btn btn-primary btn-sm" disabled={!dirty || busy} onClick={save}><Ic n="check" />{busy ? 'Saving…' : 'Save menu'}</button>
          </div>
          {!dirty && <p className="muted small" style={{ marginTop: 12 }}><Ic n="check" style={{ width: 14, height: 14, verticalAlign: -2 }} /> All changes saved. The eye button shows or hides an item on the website instantly.</p>}
        </div>
        {['header', 'mobile'].includes(cur.location) ? <Preview items={items} /> : (
          <div className="card panel"><div className="panel-head"><div><h2>Footer preview</h2></div></div>
            <h4 style={{ marginBottom: 10 }}>{name}</h4>
            <ul style={{ listStyle: 'none', display: 'grid', gap: 8 }}>{items.filter(i => i.visible).flatMap(i => [i, ...i.children.filter(c => c.visible)]).map(i => <li key={i.k}>{i.label} <span className="muted small">{hrefOf(i)}</span></li>)}</ul>
          </div>
        )}
      </div>
    </>
  );
}
