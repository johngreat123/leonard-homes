/* Appearance (Phase 6): brand settings output as CSS variables from one cached endpoint. */
import { useEffect, useState } from 'react';
import { BASE, get, post } from '../shared/api';
import { Fld, Switch, confirmDialog, useToast } from '../shared/ui';
import Loading from './Loading';
import { Ic } from './ui';
import { ImageField } from './media';

const lum = hex => { const c = hex.replace('#', '').match(/../g).map(x => parseInt(x, 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { try { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); } catch (e) { return 0; } };
const HEX = /^#[0-9a-f]{6}$/i;

function Color({ label, value, onChange, against, againstLabel }) {
  const ok = HEX.test(value);
  const r = ok && against ? ratio(value, against) : null;
  return (
    <div className="swatch">
      <input type="color" value={ok ? value : '#000000'} onChange={e => onChange(e.target.value)} aria-label={label} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <b className="small">{label}</b>
        <input type="text" value={value} onChange={e => onChange(e.target.value.trim())} aria-invalid={!ok} aria-label={`${label} hex`} />
        {!ok && <div className="contrast bad">Use a colour like #38bdf8</div>}
        {r !== null && <div className={`contrast ${r >= 4.5 ? 'ok' : 'bad'}`}>{r.toFixed(1)}:1 with {againstLabel} {r >= 4.5 ? '✓ readable' : r >= 3 ? '⚠ only for large text' : '✗ hard to read'}</div>}
      </div>
    </div>
  );
}

export default function Appearance() {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [a, setA] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { get('admin/appearance').then(r => { setD(r); setA({ ...r.appearance, logo: r.logo, favicon: r.favicon, footer_text: r.footer_text }); }); }, []);
  if (!a) return <Loading />;
  const set = (k, v) => setA(x => ({ ...x, [k]: v }));
  const onPrimary = ratio(a.primary, '#ffffff') >= 3 ? '#ffffff' : a.ink;   // same rule as the server
  const save = async reset => {
    if (reset && !(await confirmDialog({ title: 'Reset the website look?', message: 'Colours, fonts and styles go back to the Leonards Homes brand defaults (blue #1592e6, royal #2b30a6, white). Your logo and content stay.', confirmLabel: 'Reset to brand defaults', danger: true }))) return;
    if (!reset && !['primary', 'secondary', 'surface', 'ink'].every(k => HEX.test(a[k]))) return toast('Please fix the colour values first.', 'err');
    setBusy(true);
    try {
      const { logo, favicon, footer_text, ...appearance } = a;
      const r = await post('admin/appearance', reset ? { reset: true } : { appearance, logo, favicon, footer_text });
      setD(r); setA({ ...r.appearance, logo: r.logo, favicon: r.favicon, footer_text: r.footer_text });
      toast(reset ? 'Brand defaults restored' : 'Saved: every open page updates now');
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const radius = { rounded: 14, pill: 60, square: 4 }[a.button_style];

  return (
    <div className="grid-2">
      <div>
        <div className="card panel">
          <div className="panel-head"><div><h2>Brand colours</h2><p>Text on the main colour is chosen automatically for the best contrast.</p></div></div>
          <div className="swatches">
            <Color label="Main colour (buttons, footer)" value={a.primary} onChange={v => set('primary', v)} against={onPrimary} againstLabel="its button text" />
            <Color label="Accent (logo royal)" value={a.secondary} onChange={v => set('secondary', v)} against={a.surface} againstLabel="background" />
            <Color label="Background" value={a.surface} onChange={v => set('surface', v)} />
            <Color label="Text colour" value={a.ink} onChange={v => set('ink', v)} against={a.surface} againstLabel="background" />
          </div>
        </div>
        <div className="card panel">
          <div className="panel-head"><div><h2>Logo, icon & footer</h2></div></div>
          <div className="form-grid">
            <Fld label="Logo"><ImageField value={a.logo} onChange={v => set('logo', v)} folder="brand" label="Logo" /></Fld>
            <Fld label="Favicon (browser tab icon)"><ImageField value={a.favicon} onChange={v => set('favicon', v)} folder="brand" label="Favicon" /></Fld>
            <Fld label="Footer text" full><textarea value={a.footer_text || ''} onChange={e => set('footer_text', e.target.value)} maxLength={400} rows={3} /></Fld>
          </div>
        </div>
        <div className="card panel">
          <div className="panel-head"><div><h2>Style</h2></div></div>
          <div className="form-grid">
            <Fld label="Font pair"><select value={a.font_pair} onChange={e => set('font_pair', e.target.value)}>{Object.entries(d.fonts).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Fld>
            <Fld label="Buttons"><select value={a.button_style} onChange={e => set('button_style', e.target.value)}><option value="pill">Pill</option><option value="rounded">Rounded</option><option value="square">Square</option></select></Fld>
            <Fld label="Header"><select value={a.header_style} onChange={e => set('header_style', e.target.value)}><option value="glass">Glass (see-through)</option><option value="solid">Solid</option></select></Fld>
            <Fld label="WhatsApp button"><select value={a.whatsapp} onChange={e => set('whatsapp', e.target.value)}><option value="right">Bottom right</option><option value="left">Bottom left</option><option value="off">Hidden</option></select></Fld>
            <Fld label={`Glass blur: ${a.glass_blur}px`} full><input type="range" min={0} max={40} value={a.glass_blur} onChange={e => set('glass_blur', +e.target.value)} /></Fld>
            <Switch checked={a.header_sticky} onChange={v => set('header_sticky', v)} label="Sticky header" />
            <Switch checked={a.animations} onChange={v => set('animations', v)} label="Animations" />
          </div>
          <div className="modal-actions">
            <button className="btn btn-outline" disabled={busy} onClick={() => save(true)}><Ic n="refresh" />Reset to brand defaults</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => save(false)}>{busy ? 'Saving…' : 'Save appearance'}</button>
          </div>
        </div>
      </div>
      <div className="card panel" style={{ position: 'sticky', top: 90, alignSelf: 'start' }}>
        <div className="panel-head"><div><h2>Preview</h2><p>How buttons and cards will look</p></div><a className="btn btn-outline btn-sm" href={BASE + '/'} target="_blank" rel="noopener"><Ic n="ext" />Open site</a></div>
        <div style={{ background: a.surface, color: a.ink, borderRadius: 18, padding: 22, border: '1px solid rgba(0,0,0,.06)', fontFamily: d.fonts[a.font_pair]?.split(' + ')[1] }}>
          <div style={{ padding: 14, borderRadius: 14, marginBottom: 16, background: a.header_style === 'glass' ? 'rgba(255,255,255,.7)' : a.surface, backdropFilter: `blur(${a.glass_blur}px)`, boxShadow: '0 8px 20px -14px rgba(0,0,0,.4)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <b style={{ fontFamily: d.fonts[a.font_pair]?.split(' + ')[0] }}>LEONARDS <span style={{ color: a.secondary }}>HOMES</span></b><span className="small">Home · Properties · About</span>
          </div>
          <h3 style={{ fontFamily: d.fonts[a.font_pair]?.split(' + ')[0], fontSize: '1.6rem', marginBottom: 8 }}>Your dream home, <span style={{ color: a.primary }}>built with care</span></h3>
          <p style={{ opacity: .8, marginBottom: 16 }}>Buy, rent, build or manage property in Ghana.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ background: `linear-gradient(135deg, ${a.primary}, ${a.primary}bb)`, color: onPrimary, padding: '12px 22px', borderRadius: radius, fontWeight: 700 }}>Explore Properties</span>
            <span style={{ background: '#fff', border: `1px solid ${a.primary}`, color: a.ink, padding: '12px 22px', borderRadius: radius, fontWeight: 600 }}>Book a Tour</span>
          </div>
          <div style={{ marginTop: 18, padding: 16, borderRadius: 16, background: `${a.primary}22`, border: '1px solid #fff' }}>
            <b>Glass card</b><p className="small" style={{ opacity: .8 }}>Blur {a.glass_blur}px · {a.animations ? 'animations on' : 'animations off'} · header {a.header_sticky ? 'sticky' : 'not sticky'}</p>
          </div>
        </div>
        <p className="muted small" style={{ marginTop: 10 }}>Brand defaults: Leonards blue #1592e6 with white button text, royal #2b30a6 accent, white background and dark navy #0c2d48 text.</p>
      </div>
    </div>
  );
}
