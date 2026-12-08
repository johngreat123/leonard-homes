/*
 * Searchable lookup list (replaces a <select>).
 *  - The field is a search input showing the current choice; typing in it filters the list below it.
 *  - Phones: tapping the field slides up a bottom sheet with its own search box (no keyboard jump in the row).
 *  - Keyboard: ↑/↓ move, Enter picks, Esc closes; typing filters. ARIA combobox + listbox.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../shared/icons';
import { useIsMobile } from '../shared/Carousel';

export function Lookup({ label, value, onChange, options, anyLabel = 'Any', icon, className = '', hideLabel = false }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const btn = useRef(null), input = useRef(null), list = useRef(null), root = useRef(null), pop = useRef(null);
  const phone = useIsMobile('(max-width: 700px)');   // phones: bottom sheet, rendered at page level
  const id = useId();
  const all = useMemo(() => [{ value: '', label: anyLabel }, ...options.map(o => typeof o === 'object' ? o : { value: String(o), label: String(o) })], [options, anyLabel]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? all.filter(o => o.value !== '' && o.label.toLowerCase().includes(s)) : all;
  }, [all, q]);
  const current = all.find(o => String(o.value) === String(value ?? '')) || all[0];

  const close = (focusField = true) => { setOpen(false); setQ(''); if (focusField) setTimeout(() => btn.current?.focus(), 0); };
  const pick = o => { onChange(o.value); close(); };

  useEffect(() => {
    if (!open) return;
    if (!q) setActive(Math.max(0, shown.findIndex(o => String(o.value) === String(value ?? ''))));
    if (phone) setTimeout(() => input.current?.focus({ preventScroll: true }), 30);
    const off = e => { if (!root.current?.contains(e.target) && !pop.current?.contains(e.target)) close(false); };
    document.addEventListener('pointerdown', off);
    return () => document.removeEventListener('pointerdown', off);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (q) setActive(0); }, [q]);
  useEffect(() => { list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' }); }, [active, open]);

  const wrap = node => phone ? createPortal(<div className="lk-portal">{node}</div>, document.body) : node;

  const onKey = e => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); setOpen(true); }
      if (e.key === 'Escape' && value) { e.preventDefault(); e.stopPropagation(); onChange(''); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(shown.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(shown.length - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[active]) pick(shown[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close(false);
  };

  return (
    <div ref={root} className={`lk${open ? ' open' : ''} ${className}`}>
      {!hideLabel && <span className="lk-label" id={`${id}-l`}>{label}</span>}
      {/* The field itself is a search input: type to filter the list (phones open the bottom sheet instead) */}
      <div className={`lk-btn lk-field${value ? ' set' : ''}${open ? ' on' : ''}`} onClick={e => { if (e.target === e.currentTarget) { setOpen(true); btn.current?.focus(); } }}>
        <Icon name={open && !phone ? 'search' : (icon || 'search')} size={16} />
        <input ref={btn} className="lk-in" type="text" role="combobox" autoComplete="off" spellCheck={false}
          readOnly={phone} inputMode={phone ? 'none' : undefined}
          aria-label={`${label}: ${current.label}. Type to search`} aria-expanded={open} aria-haspopup="listbox"
          aria-controls={open ? `${id}-list` : undefined} aria-activedescendant={open && !phone && shown[active] ? `${id}-o${active}` : undefined}
          value={open && !phone ? q : (value ? current.label : '')}
          placeholder={open ? `Search ${label.toLowerCase()}…` : (hideLabel ? `${label}: ${anyLabel}` : anyLabel)}
          onClick={() => setOpen(true)}
          onChange={e => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={onKey} />
        {value && !open
          ? <button type="button" className="lk-clear" onClick={() => onChange('')} aria-label={`Clear ${label}`}>×</button>
          : <button type="button" className="lk-chev-btn" tabIndex={-1} aria-hidden="true" onClick={() => { setOpen(o => !o); btn.current?.focus(); }}><Icon name="down" size={16} className="lk-chev" /></button>}
      </div>
      {open && wrap(<>
        <div className="lk-scrim" aria-hidden="true" onClick={() => close()} />
        <div ref={pop} className={`lk-pop${phone ? ' sheet' : ''}`} role="dialog" aria-label={`Choose ${label}`}>
          <div className="lk-head"><b>{label}</b><button type="button" className="lk-x" onClick={() => close()} aria-label="Close">×</button></div>
          {phone && <label className="lk-search"><Icon name="search" size={16} /><span className="sr-only">Search {label}</span>
            <input ref={input} type="search" value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey} placeholder={`Search ${label.toLowerCase()}…`}
              role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-activedescendant={shown[active] ? `${id}-o${active}` : undefined}
              autoComplete="off" enterKeyHint="done" /></label>}
          <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="lk-list">
            {shown.map((o, i) => {
              const sel = String(o.value) === String(value ?? '');
              return (
                <li key={o.value + '|' + i} id={`${id}-o${i}`} role="option" aria-selected={sel} data-active={i === active}
                  onMouseMove={() => setActive(i)} onClick={() => pick(o)}>
                  <span>{o.label}</span>{sel && <Icon name="check" size={16} />}
                </li>
              );
            })}
            {!shown.length && <li className="lk-none" role="presentation">No match for “{q}”</li>}
          </ul>
        </div>
      </>)}
    </div>
  );
}

/* Shared option lists */
export const TYPE_OPTS = [{ value: 'sale', label: 'For Sale' }, { value: 'rent', label: 'For Rent' }, { value: 'airbnb', label: 'Airbnb / Short stay' }, { value: 'land', label: 'Land' }];
export const BED_OPTS = [1, 2, 3, 4, 5].map(b => ({ value: String(b), label: `${b}+ bedrooms` }));
export const PRICE_OPTS = [[5000, 'GH₵ 5,000'], [10000, 'GH₵ 10,000'], [20000, 'GH₵ 20,000'], [100000, 'GH₵ 100,000'], [500000, 'GH₵ 500,000'], [1000000, 'GH₵ 1 million'], [3000000, 'GH₵ 3 million']]
  .map(([v, l]) => ({ value: String(v), label: `Up to ${l}` }));
export const SORT_OPTS = [{ value: 'price_asc', label: 'Price: low to high' }, { value: 'price_desc', label: 'Price: high to low' }];
