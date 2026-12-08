/* Pages (Phase 6 page builder) and Legal Pages (Phase 4). */
import { useEffect, useMemo, useRef, useState } from 'react';
import { BASE, ago, del, fmtDate, get, post } from '../shared/api';
import { Empty, Fld, Modal, Switch, confirmDialog, moveItem, useSortable, useToast } from '../shared/ui';
import Loading from './Loading';
import { Ic, TableSearch, matchRow } from './ui';
import { ImageField, VideoField } from './media';
import RichText from './RichText';
import { can } from './sections';
import { useAdmin, useEditedBy, useLive } from './context';

const BLOCKS = {
  hero: { label: 'Hero', icon: 'image', data: { title: 'Page headline', subtitle: '', image: '', images: [], button_label: '', button_url: '' }, style: { background: 'image', align: 'left', spacing: 'large' } },
  richtext: { label: 'Rich text', icon: 'text', data: { heading: '', html: '<p>Write something…</p>' } },
  image_text: { label: 'Image + text', icon: 'file', data: { heading: 'Heading', html: '<p>Text beside the image.</p>', image: '', image_side: 'left', button_label: '', button_url: '' } },
  gallery: { label: 'Gallery carousel', icon: 'image', data: { heading: '', images: [] } },
  property_grid: { label: 'Property grid', icon: 'home', data: { heading: 'Available properties', type: '', location: '', limit: 6 } },
  services: { label: 'Services grid', icon: 'grid', data: { heading: 'What we do', subtitle: '' }, style: { background: 'ice' } },
  team: { label: 'Team', icon: 'users', data: { heading: 'Meet the team', subtitle: '' } },
  stats: { label: 'Stats counters', icon: 'trend', data: { heading: '', items: [{ value: 100, suffix: '+', label: 'Happy clients' }, { value: 10, suffix: '', label: 'Years' }] }, style: { align: 'center' } },
  faq: { label: 'FAQ accordion', icon: 'help', data: { heading: 'Frequently asked questions', items: [{ q: 'Question?', a: '<p>Answer.</p>' }] } },
  cta: { label: 'Call to action', icon: 'star', data: { title: 'Ready to get started?', text: '', button_label: 'Contact us', button_url: '#contact' }, style: { align: 'center' } },
  contact: { label: 'Contact / enquiry form', icon: 'mail', data: { heading: 'Send an enquiry', interest: 'Buying' }, style: { background: 'ice', anchor: 'contact' } },
  owner_form: { label: 'Owner lead form (sell / let / manage)', icon: 'home', data: { heading: 'Tell us about your property', eyebrow: 'For property owners', side_title: 'Let us sell, rent or manage it for you', side_text: 'Tell us about your property and our team will call you with a free valuation and a plan.', points: [], service: 'Sell my property' }, style: { background: 'ice', anchor: 'owner-form' } },
  tour: { label: 'Book a Tour form', icon: 'calendar', data: { heading: 'Book a tour', text: '' }, style: { background: 'ice' } },
  video: { label: 'Video', icon: 'video', data: { heading: '', youtube: '', file: '', poster: '' } },
  map: { label: 'Google map', icon: 'map', data: { heading: 'Find us', query: 'East Legon, Accra' } },
  spacer: { label: 'Spacer / divider', icon: 'space', data: { size: 'medium', divider: true } },
};
const STYLE_DEFAULT = { background: 'white', bg_image: '', align: 'left', spacing: 'medium', animation: 'fade', mobile: true, desktop: true, anchor: '' };
const newBlock = type => ({ id: 'b' + Math.random().toString(36).slice(2, 9), type, data: structuredClone(BLOCKS[type].data), style: { ...STYLE_DEFAULT, ...(BLOCKS[type].style || {}) } });
const blockTitle = b => b.data.heading || b.data.title || (b.data.html || '').replace(/<[^>]+>/g, ' ').trim().slice(0, 40) || '';

/* ---------- Per-block field editors ---------- */
function ListEditor({ items, onChange, render, add, addLabel }) {
  return (
    <div className="list-edit">
      {items.map((it, i) => (
        <div className="item" key={i}>
          <div style={{ display: 'grid', gap: 8 }}>{render(it, v => onChange(items.map((x, j) => j === i ? { ...x, ...v } : x)))}</div>
          <div style={{ display: 'grid', gap: 4, alignContent: 'start' }}>
            <button type="button" className="icon-btn" aria-label="Move up" disabled={!i} onClick={() => { const l = [...items]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; onChange(l); }}><Ic n="up" /></button>
            <button type="button" className="icon-btn del" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}><Ic n="trash" /></button>
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange([...items, add()])}><Ic n="plus" />{addLabel}</button>
    </div>
  );
}

function BlockFields({ b, set }) {
  const d = b.data;
  const T = (k, label, ph) => <Fld label={label}><input value={d[k] ?? ''} onChange={e => set({ [k]: e.target.value })} placeholder={ph} /></Fld>;
  const btn = <div className="style-grid">{T('button_label', 'Button label')}{T('button_url', 'Button link', '/properties or https://…')}</div>;
  switch (b.type) {
    case 'hero': return <>{T('title', 'Headline')}<Fld label="Text"><textarea value={d.subtitle} onChange={e => set({ subtitle: e.target.value })} rows={3} /></Fld>
      <Fld label="Background image"><ImageField value={d.image} onChange={v => set({ image: v })} folder="pages" /></Fld>
      <Fld label="Extra slides (turns the hero into a carousel)"><ListEditor items={d.images || []} onChange={v => set({ images: v })} addLabel="Add slide image" add={() => ({ src: '', alt: '' })}
        render={(it, up) => <ImageField value={it.src} onChange={v => up({ src: v })} folder="pages" />} /></Fld>{btn}</>;
    case 'richtext': return <>{T('heading', 'Heading')}<RichText value={d.html} onChange={v => set({ html: v })} /></>;
    case 'image_text': return <>{T('heading', 'Heading')}<RichText value={d.html} onChange={v => set({ html: v })} minHeight={110} />
      <Fld label="Image"><ImageField value={d.image} onChange={v => set({ image: v })} folder="pages" /></Fld>
      <Fld label="Image side"><select value={d.image_side} onChange={e => set({ image_side: e.target.value })}><option value="left">Left</option><option value="right">Right</option></select></Fld>{btn}</>;
    case 'gallery': return <>{T('heading', 'Heading')}<ListEditor items={d.images || []} onChange={v => set({ images: v })} addLabel="Add image" add={() => ({ src: '', alt: '' })}
      render={(it, up) => <><ImageField value={it.src} onChange={v => up({ src: v })} folder="pages" /><input value={it.alt || ''} onChange={e => up({ alt: e.target.value })} placeholder="Describe the image (for screen readers)" /></>} /></>;
    case 'property_grid': return <>{T('heading', 'Heading')}<div className="style-grid">
      <Fld label="Type"><select value={d.type} onChange={e => set({ type: e.target.value })}><option value="">All</option><option value="sale">For sale</option><option value="rent">For rent</option><option value="airbnb">Airbnb</option><option value="land">Land</option></select></Fld>
      {T('location', 'Location contains', 'e.g. East Legon')}
      <Fld label="How many"><input type="number" min={1} max={12} value={d.limit} onChange={e => set({ limit: +e.target.value })} /></Fld></div></>;
    case 'services': case 'team': return <>{T('heading', 'Heading')}{T('subtitle', 'Subtitle')}</>;
    case 'stats': return <>{T('heading', 'Heading')}<ListEditor items={d.items || []} onChange={v => set({ items: v })} addLabel="Add counter" add={() => ({ value: 0, suffix: '', label: '' })}
      render={(it, up) => <div className="style-grid"><input type="number" value={it.value} onChange={e => up({ value: e.target.value })} aria-label="Number" /><input value={it.suffix} onChange={e => up({ suffix: e.target.value })} placeholder="Suffix (+, %)" /><input style={{ gridColumn: '1/-1' }} value={it.label} onChange={e => up({ label: e.target.value })} placeholder="Label" /></div>} /></>;
    case 'faq': return <>{T('heading', 'Heading')}<ListEditor items={d.items || []} onChange={v => set({ items: v })} addLabel="Add question" add={() => ({ q: '', a: '' })}
      render={(it, up) => <><input value={it.q} onChange={e => up({ q: e.target.value })} placeholder="Question" /><RichText value={it.a} onChange={v => up({ a: v })} label="Answer" minHeight={70} /></>} /></>;
    case 'cta': return <>{T('title', 'Title')}{T('text', 'Text')}{btn}</>;
    case 'contact': return <>{T('heading', 'Heading')}<Fld label="Pre-selected interest"><select value={d.interest} onChange={e => set({ interest: e.target.value })}>{['Buying', 'Renting', 'Airbnb / Hostel', 'Land', 'Custom build', 'Property management', 'Listing my property'].map(o => <option key={o}>{o}</option>)}</select></Fld></>;
    case 'tour': return <>{T('heading', 'Heading')}{T('text', 'Text')}</>;
    case 'owner_form': return <>{T('heading', 'Form heading')}{T('eyebrow', 'Small label')}{T('side_title', 'Side title')}{T('side_text', 'Side text')}
      <Fld label="Selling points (one per line, empty = default list)"><textarea rows={4} value={(d.points || []).join('\n')} onChange={e => set({ points: e.target.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8) })} /></Fld>
      <Fld label="Pre-selected service"><select value={d.service || 'Sell my property'} onChange={e => set({ service: e.target.value })}>{['Sell my property', 'Rent out my property', 'Property management', 'Airbnb / short-let management'].map(o => <option key={o}>{o}</option>)}</select></Fld>
      <p className="muted small">Requests arrive in Leads & Enquiries under the "Owners" tab.</p></>;
    case 'video': return <>{T('heading', 'Heading')}{T('youtube', 'YouTube link', 'https://www.youtube.com/watch?v=…')}
      <Fld label="…or upload a video (compressed automatically)"><VideoField value={d.file} poster={d.poster} onChange={(v, p) => set({ file: v, poster: p })} /></Fld></>;
    case 'map': return <>{T('heading', 'Heading')}{T('query', 'Address or place', 'East Legon, Accra')}</>;
    case 'spacer': return <div className="style-grid"><Fld label="Size"><select value={d.size} onChange={e => set({ size: e.target.value })}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></Fld>
      <div className="fld"><span>&nbsp;</span><Switch checked={d.divider} onChange={v => set({ divider: v })} label="Show a line" /></div></div>;
    default: return null;
  }
}

function StyleFields({ s, set }) {
  const sel = (k, label, opts) => <Fld label={label}><select value={s[k]} onChange={e => set({ [k]: e.target.value })}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Fld>;
  return (
    <details>
      <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: '.85rem' }}>Style & visibility</summary>
      <div className="style-grid" style={{ marginTop: 10 }}>
        {sel('background', 'Background', [['white', 'White'], ['ice', 'Ice blue'], ['dark', 'Dark glass'], ['gradient', 'Gradient'], ['image', 'Image']])}
        {sel('align', 'Text alignment', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']])}
        {sel('spacing', 'Spacing', [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']])}
        {sel('animation', 'Animation', [['none', 'None'], ['fade', 'Fade'], ['slide', 'Slide'], ['zoom', 'Zoom']])}
        {s.background === 'image' && <div className="full" style={{ gridColumn: '1/-1' }}><Fld label="Background image"><ImageField value={s.bg_image} onChange={v => set({ bg_image: v })} folder="pages" /></Fld></div>}
        <Switch checked={s.mobile !== false} onChange={v => set({ mobile: v })} label="Show on mobile" />
        <Switch checked={s.desktop !== false} onChange={v => set({ desktop: v })} label="Show on desktop" />
        <Fld label="Anchor ID (for #links)"><input value={s.anchor || ''} onChange={e => set({ anchor: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '') })} placeholder="e.g. contact" /></Fld>
      </div>
    </details>
  );
}

/* ---------- Live preview iframe ---------- */
function PreviewPane({ payload }) {
  const frame = useRef(null);
  const [device, setDevice] = useState('desktop');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const onMsg = e => { if (e.origin === location.origin && e.data?.type === 'lh-preview-ready') setReady(true); };
    addEventListener('message', onMsg); return () => removeEventListener('message', onMsg);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => frame.current?.contentWindow?.postMessage({ type: 'lh-preview', ...payload }, location.origin), 200);
    return () => clearTimeout(t);
  }, [payload, ready]);
  return (
    <div className="preview-pane card panel">
      <div className="panel-head" style={{ marginBottom: 10 }}>
        <div><h2>Live preview</h2><p>Updates as you type (not saved yet)</p></div>
        <div className="seg" role="group" aria-label="Preview size">
          {[['desktop', 'desktop'], ['tablet', 'tablet'], ['mobile', 'phone']].map(([k, ic]) => <button key={k} aria-pressed={device === k} onClick={() => setDevice(k)} aria-label={k}><Ic n={ic} /></button>)}
        </div>
      </div>
      <iframe ref={frame} className={`preview-frame ${device}`} src={`${BASE}/preview`} title="Page preview" />
    </div>
  );
}

/* ---------- Page editor ---------- */
function PageEditor({ id, onBack }) {
  const { user, rt } = useAdmin();
  const toast = useToast();
  const [p, setP] = useState(null);
  const [open, setOpen] = useState(null);
  const [menus, setMenus] = useState(null);
  const [addMenu, setAddMenu] = useState({ menu_id: '', parent_id: '' });
  const [busy, setBusy] = useState(false);
  const [editedBy, clearEdited] = useEditedBy('pages', p?.id);
  const list = useRef(null);

  useEffect(() => {
    if (id === 'new') setP({ title: 'New page', slug: '', status: 'draft', sections: [newBlock('hero'), newBlock('richtext')], meta_title: '', meta_description: '', og_image: '', show_in_menu: 0 });
    else get('admin/pages/' + id).then(setP).catch(e => { toast(e.message, 'err'); onBack(); });
    if (can(user, 'menus')) get('admin/menus').then(setMenus).catch(() => {});
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const { start, cls } = useSortable({ container: list, onDrop: (a, b, pos) => setP(x => ({ ...x, sections: moveItem(x.sections, a, b, pos === 'inside' ? 'after' : pos) })) });
  const payload = useMemo(() => p && ({ kind: 'page', title: p.title, sections: p.sections }), [p]);
  if (!p) return <Loading />;
  const setB = (bid, part, v) => setP(x => ({ ...x, sections: x.sections.map(b => b.id === bid ? { ...b, [part]: { ...b[part], ...v } } : b) }));
  const add = type => { const b = newBlock(type); setP(x => ({ ...x, sections: [...x.sections, b] })); setOpen(b.id); };

  const save = async (status, force = false) => {
    setBusy(true);
    const data = { ...p, status: status || p.status, force, add_to_menu: addMenu.menu_id ? addMenu : undefined };
    try {
      const r = await post('admin/pages', { data });
      setP(r.page); setAddMenu({ menu_id: '', parent_id: '' }); clearEdited();
      toast(r.page.status === 'published' ? 'Published: live on the website now' : 'Saved as draft');
      if (id === 'new') onBack(r.page.id);
    } catch (e) {
      if (e.data?.conflict && await confirmDialog({ title: 'Someone else changed this page', message: e.message + '\nSaving now replaces their changes with yours.', confirmLabel: 'Overwrite with mine', cancelLabel: 'Keep theirs', danger: true })) { setBusy(false); return save(status, true); }
      toast(e.message, 'err');
    }
    setBusy(false);
  };
  const menuParents = menus?.menus.find(m => String(m.id) === String(addMenu.menu_id))?.items || [];

  return (
    <div className="builder">
      <div className="editor">
        <div className="card panel">
          <div className="panel-head">
            <button className="btn btn-ghost btn-sm" onClick={() => onBack()}><Ic n="left" />All pages</button>
            <div className="tools">
              {p.id && p.status === 'published' && <a className="btn btn-outline btn-sm" href={`${BASE}/p/${p.slug}`} target="_blank" rel="noopener"><Ic n="ext" />View</a>}
              <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => save('draft')}>Save draft</button>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => save('published')}>{p.status === 'published' ? 'Update' : 'Publish'}</button>
            </div>
          </div>
          {editedBy && <div className="presence">Edited by {editedBy.name} just now. <button className="btn btn-ghost btn-sm" onClick={() => { get('admin/pages/' + p.id).then(setP); clearEdited(); }}>Load latest</button></div>}
          <div className="form-grid">
            <Fld label="Page title" full><input value={p.title} onChange={e => setP({ ...p, title: e.target.value })} /></Fld>
            <Fld label="Web address" hint={`${location.origin}${BASE}/p/${p.slug || '…'}`}><input value={p.slug} onChange={e => setP({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} placeholder="auto from title" /></Fld>
            <div className="fld"><span className="fl">Status</span><span className={`tag ${p.status}`}>{p.status === 'published' ? 'Published (visible)' : 'Draft (hidden)'}</span>{p.updated_at && <div className="hint">Updated {ago(p.updated_at)}{p.editor ? ` by ${p.editor}` : ''}</div>}</div>
          </div>
          <details style={{ marginTop: 12 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>SEO & sharing</summary>
            <div className="form-grid" style={{ marginTop: 10 }}>
              <Fld label="SEO title" full><input value={p.meta_title || ''} onChange={e => setP({ ...p, meta_title: e.target.value })} maxLength={200} /></Fld>
              <Fld label="Meta description" full hint={`${(p.meta_description || '').length}/300`}><textarea value={p.meta_description || ''} onChange={e => setP({ ...p, meta_description: e.target.value })} maxLength={300} rows={2} /></Fld>
              <Fld label="Share image (Open Graph)" full><ImageField value={p.og_image} onChange={v => setP({ ...p, og_image: v })} folder="pages" /></Fld>
            </div>
          </details>
          {menus && (
            <details style={{ marginTop: 12 }}>
              <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Add this page to a menu</summary>
              <div className="form-grid" style={{ marginTop: 10 }}>
                <Fld label="Menu"><select value={addMenu.menu_id} onChange={e => setAddMenu({ menu_id: e.target.value, parent_id: '' })}><option value="">Don't add</option>{menus.menus.map(m => <option key={m.id} value={m.id}>{m.name} ({m.location})</option>)}</select></Fld>
                <Fld label="Position"><select value={addMenu.parent_id} disabled={!addMenu.menu_id} onChange={e => setAddMenu({ ...addMenu, parent_id: e.target.value })}><option value="">Main menu item</option>{menuParents.map(i => <option key={i.id} value={i.id}>Submenu of "{i.label}"</option>)}</select></Fld>
                <p className="hint full">Added when you save.</p>
              </div>
            </details>
          )}
        </div>

        <div className="card panel">
          <div className="panel-head"><div><h2>Sections</h2><p>Drag ⠿ to reorder. Click a section to edit it.</p></div></div>
          <div className="blocks" ref={list}>
            {p.sections.map((b, i) => (
              <div key={b.id} data-sort-id={b.id} className={`block${open === b.id ? ' open' : ''}${cls(b.id)}`}>
                <div className="block-head">
                  <button type="button" className="handle" aria-label="Drag to reorder" onPointerDown={start(b.id)}><Ic n="drag" /></button>
                  <button type="button" className="ttl" onClick={() => setOpen(open === b.id ? null : b.id)} aria-expanded={open === b.id}>
                    {BLOCKS[b.type]?.label}<small>{blockTitle(b)}</small>
                  </button>
                  {b.style.mobile === false && <span className="tag" title="Hidden on mobile"><Ic n="phone" style={{ width: 12, height: 12 }} /> off</span>}
                  {b.style.desktop === false && <span className="tag" title="Hidden on desktop"><Ic n="desktop" style={{ width: 12, height: 12 }} /> off</span>}
                  <button type="button" className="icon-btn" aria-label="Move up" disabled={!i} onClick={() => setP(x => { const s = [...x.sections]; [s[i - 1], s[i]] = [s[i], s[i - 1]]; return { ...x, sections: s }; })}><Ic n="up" /></button>
                  <button type="button" className="icon-btn" aria-label="Duplicate" onClick={() => setP(x => { const s = [...x.sections]; s.splice(i + 1, 0, { ...structuredClone(b), id: newBlock(b.type).id }); return { ...x, sections: s }; })}><Ic n="copy" /></button>
                  <button type="button" className="icon-btn del" aria-label="Remove" onClick={async () => (await confirmDialog({ title: 'Remove this section?', message: 'The section is removed from the page. Nothing changes on the website until you save.', confirmLabel: 'Remove section', danger: true })) && setP(x => ({ ...x, sections: x.sections.filter(s => s.id !== b.id) }))}><Ic n="trash" /></button>
                </div>
                {open === b.id && (
                  <div className="block-body">
                    <BlockFields b={b} set={v => setB(b.id, 'data', v)} />
                    <StyleFields s={b.style} set={v => setB(b.id, 'style', v)} />
                  </div>
                )}
              </div>
            ))}
            {!p.sections.length && <Empty icon="file">Add your first section below.</Empty>}
          </div>
          <h3 style={{ fontSize: '.9rem', margin: '18px 0 10px' }}>Add a section</h3>
          <div className="palette">{Object.entries(BLOCKS).map(([k, v]) => <button key={k} type="button" onClick={() => add(k)}><Ic n={v.icon} />{v.label}</button>)}</div>
        </div>
      </div>
      <PreviewPane payload={payload} />
    </div>
  );
}

/* ---------- Pages list ---------- */
export function Pages() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const load = () => get('admin/pages?type=custom').then(r => setRows(r.rows)).catch(e => toast(e.message, 'err'));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLive('pages', () => !edit && load(), [edit]);
  if (edit) return <PageEditor key={edit} id={edit} onBack={newId => { if (newId) setEdit(newId); else { setEdit(null); load(); } }} />;

  const toggle = async (r, published) => {
    setRows(rs => rs.map(x => x.id === r.id ? { ...x, status: published ? 'published' : 'draft' } : x));
    try { await post(`admin/pages/${r.id}/status`, { status: published ? 'published' : 'draft' }); toast(published ? 'Page is now visible' : 'Page hidden from the website'); }
    catch (e) { toast(e.message, 'err'); load(); }
  };
  const dup = async r => { try { const x = await post(`admin/pages/${r.id}/duplicate`); toast('Copy created (draft)'); setEdit(x.id); } catch (e) { toast(e.message, 'err'); } };
  const remove = async r => { if (!(await confirmDialog({ title: 'Delete this page?', message: `"${r.title}" will be deleted and menu links to it are removed too. This cannot be undone.`, confirmLabel: 'Delete page', danger: true }))) return; try { await del('admin/pages/' + r.id); load(); toast('Deleted'); } catch (e) { toast(e.message, 'err'); } };
  const list = (rows || []).filter(r => matchRow({ title: r.title, slug: r.slug, status: r.status === 'published' ? 'shown visible' : 'hidden draft', by: r.updated_by_name }, q));
  return (
    <div className="card panel">
      <div className="panel-head"><div><h2>Pages</h2><p>Hidden pages show a 404 and disappear from menus.</p></div>
        <div className="tools"><TableSearch value={q} onChange={setQ} placeholder="Search pages…" /><button className="btn btn-primary" onClick={() => setEdit('new')}><Ic n="plus" />New page</button></div></div>
      {!rows ? <Loading bare /> : !list.length ? <Empty icon={q ? 'search' : 'file'}>{q ? `Nothing matches “${q}”.` : 'No pages yet.'}</Empty> : (
        <div className="table-wrap"><table className="stack">
          <thead><tr><th>Page</th><th>Visible</th><th>Updated</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{list.map(r => (
            <tr key={r.id}>
              <td data-label="Page"><div className="t">{r.title}</div><div className="s">/p/{r.slug}</div></td>
              <td data-label="Visible"><Switch checked={r.status === 'published'} onChange={v => toggle(r, v)} label={r.status === 'published' ? 'Shown' : 'Hidden'} /></td>
              <td data-label="Updated" className="s">{ago(r.updated_at)}{r.updated_by_name ? ` · ${r.updated_by_name}` : ''}</td>
              <td className="actions-cell"><div className="actions">
                {r.status === 'published' && <a className="icon-btn" href={`${BASE}/p/${r.slug}`} target="_blank" rel="noopener" aria-label="View"><Ic n="ext" /></a>}
                <button className="icon-btn" aria-label="Edit" onClick={() => setEdit(r.id)}><Ic n="edit" /></button>
                <button className="icon-btn" aria-label="Duplicate" onClick={() => dup(r)}><Ic n="copy" /></button>
                <button className="icon-btn del" aria-label="Delete" onClick={() => remove(r)}><Ic n="trash" /></button>
              </div></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}

/* ---------- Legal pages ---------- */
export function Legal() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [p, setP] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editedBy, clearEdited] = useEditedBy('legal', p?.id);
  useEffect(() => { get('admin/pages?type=legal').then(r => setRows(r.rows)); }, [p?.id]);
  const open = id => get('admin/pages/' + id).then(setP);
  const save = async (force = false) => {
    setBusy(true);
    try { const r = await post('admin/pages', { data: { ...p, force } }); setP(r.page); clearEdited(); toast('Saved: the website shows the new "Last updated" date'); }
    catch (e) { if (e.data?.conflict && await confirmDialog({ title: 'Someone else changed this page', message: e.message + '\nSaving now replaces their changes with yours.', confirmLabel: 'Overwrite with mine', cancelLabel: 'Keep theirs', danger: true })) { setBusy(false); return save(true); } toast(e.message, 'err'); }
    setBusy(false);
  };
  if (p) return (
    <div className="card panel">
      <div className="panel-head">
        <button className="btn btn-ghost btn-sm" onClick={() => setP(null)}><Ic n="left" />Legal pages</button>
        <div className="tools"><a className="btn btn-outline btn-sm" href={`${BASE}/${p.slug}`} target="_blank" rel="noopener"><Ic n="ext" />View</a><button className="btn btn-primary btn-sm" disabled={busy} onClick={() => save()}>Save</button></div>
      </div>
      <div className="note"><Ic n="shield" />Draft. Have a lawyer review before publishing.</div>
      {editedBy && <div className="presence">Edited by {editedBy.name} just now. <button className="btn btn-ghost btn-sm" onClick={() => { open(p.id); clearEdited(); }}>Load latest</button></div>}
      <div className="form-grid">
        <Fld label="Title"><input value={p.title} onChange={e => setP({ ...p, title: e.target.value })} /></Fld>
        <div className="fld"><span className="fl">Last updated</span>{fmtDate(p.updated_at)}{p.editor ? ` by ${p.editor}` : ''}</div>
        <Fld label="Meta description" full><input value={p.meta_description || ''} onChange={e => setP({ ...p, meta_description: e.target.value })} maxLength={300} /></Fld>
      </div>
      <div style={{ marginTop: 14 }}><RichText value={p.body} onChange={v => setP(x => ({ ...x, body: v }))} label={p.title} minHeight={420} /></div>
      <p className="hint muted small" style={{ marginTop: 8 }}>Tip: if you change which cookies are used, also raise "Cookie policy version" in Site Settings so visitors are asked again.</p>
    </div>
  );
  return (
    <div className="card panel">
      <div className="note"><Ic n="shield" />Draft. Have a lawyer review before publishing.</div>
      {!rows ? <Loading bare /> : rows.map(r => (
        <div key={r.id} className="listing-card" style={{ gridTemplateColumns: '1fr auto' }}>
          <div><h3>{r.title}</h3><div className="muted small">/{r.slug} · last updated {fmtDate(r.updated_at)}{r.updated_by_name ? ` by ${r.updated_by_name}` : ''}</div></div>
          <div className="acts"><a className="btn btn-outline btn-sm" href={`${BASE}/${r.slug}`} target="_blank" rel="noopener">View</a><button className="btn btn-primary btn-sm" onClick={() => open(r.id)}>Edit</button></div>
        </div>
      ))}
    </div>
  );
}
