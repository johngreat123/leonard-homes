/*
 * Menus rendered from the database (Admin > Menus).
 * Desktop: glass dropdowns on hover AND click/keyboard (Enter, Space, Esc, arrow keys, aria-expanded).
 * Mobile: slide-in panel with accordion submenus. The current page is highlighted.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from '../shared/icons';
import { BASE, asset } from '../shared/api';
import { useSite } from './SiteContext';
import { openCookieSettings } from './CookieBanner';
import { SearchPanel } from './PropertySearch';

/** Is this menu link the current page? */
export function useIsActive() {
  const loc = useLocation();
  return href => {
    if (!href || !href.startsWith('/') || href.includes('#')) return false;
    const [p, q] = href.split('?');
    if (p !== loc.pathname) return false;
    if (!q) return !loc.search || p !== '/properties';
    const want = new URLSearchParams(q), have = new URLSearchParams(loc.search);
    return [...want].every(([k, v]) => have.get(k) === v);
  };
}

/** Internal links use the router; "#cookie-settings" opens the cookie banner; external links open normally. */
export function SmartLink({ href, newTab, className, children, onClick, ...rest }) {
  if (href === '#cookie-settings') {
    return <button type="button" className={className} onClick={e => { openCookieSettings(); onClick?.(e); }} {...rest}>{children}</button>;
  }
  // /admin and /account are separate apps: load them as normal pages (the website router would show "Page not found")
  if (href && /^\/(admin|account)(\/|$|\?)/.test(href)) {
    return <a href={BASE + href} className={className} onClick={onClick} {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest}>{children}</a>;
  }
  if (href && href.startsWith('/') && !newTab) {
    return <Link to={href} className={className} onClick={onClick} {...rest}>{children}</Link>;
  }
  return <a href={href || '#'} className={className} onClick={onClick} {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest}>{children}</a>;
}

/** "Properties" menu item: opens a wide search panel (fixed inputs, scrollable results). */
function SearchItem({ item, isActive, topIndex, menuRef }) {
  const [open, setOpen] = useState(false);
  const li = useRef(null), btn = useRef(null);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname, loc.search]);
  useEffect(() => {
    if (!open) return;
    const off = e => !li.current?.contains(e.target) && setOpen(false);
    const key = e => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', key); };
  }, [open]);
  const active = isActive(item.href) || item.children?.some(c => isActive(c.href)) || loc.pathname.startsWith('/propert');
  const focusTop = d => { const tops = [...menuRef.current.querySelectorAll('[data-top]')]; tops[(topIndex + d + tops.length) % tops.length]?.focus(); };
  return (
    <li ref={li} className={`mega${open ? ' open' : ''}`}>
      <button ref={btn} type="button" className={`menu-link${active ? ' active' : ''}`} aria-expanded={open} aria-controls="search-panel" aria-haspopup="dialog"
        data-top={topIndex} onClick={() => setOpen(o => !o)}
        onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); setOpen(false); focusTop(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); setOpen(false); focusTop(-1); } }}>
        <Icon name="search" className="chev-s" />{item.label}<Icon name="down" className="chev" />
      </button>
      <div id="search-panel" className="search-drop" role="dialog" aria-label="Search properties">
        {open && <SearchPanel links={item.children || []} onNavigate={() => setOpen(false)} autoFocus />}
      </div>
    </li>
  );
}

function DropdownItem({ item, index, isActive, close, menuRef, topIndex }) {
  const [open, setOpen] = useState(false);
  const li = useRef(null), btn = useRef(null), hoverT = useRef(null);
  const hasKids = item.children?.length > 0;
  const childActive = hasKids && item.children.some(c => isActive(c.href));
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname, loc.search]);
  useEffect(() => {
    if (!open) return;
    const off = e => !li.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', off);
    return () => document.removeEventListener('pointerdown', off);
  }, [open]);

  if (item.style === 'search') return <SearchItem item={item} isActive={isActive} topIndex={topIndex} menuRef={menuRef} />;
  if (item.style === 'button') {
    return <li><SmartLink href={item.href} newTab={item.new_tab} className="btn btn-primary" data-track={item.href?.includes('/account') ? 'click_advertise' : undefined}>{item.label}</SmartLink></li>;
  }
  if (!hasKids) {
    return <li><SmartLink href={item.href} newTab={item.new_tab} className={`menu-link${isActive(item.href) ? ' active' : ''}`} aria-current={isActive(item.href) ? 'page' : undefined} data-top={topIndex}>{item.label}</SmartLink></li>;
  }
  const links = () => [...li.current.querySelectorAll('.dropdown a, .dropdown button')];
  const focusTop = d => {
    const tops = [...menuRef.current.querySelectorAll('[data-top]')];
    tops[(topIndex + d + tops.length) % tops.length]?.focus();
  };
  const onBtnKey = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setTimeout(() => links()[0]?.focus(), 20); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setTimeout(() => links().at(-1)?.focus(), 20); }
    if (e.key === 'Escape') { setOpen(false); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setOpen(false); focusTop(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setOpen(false); focusTop(-1); }
  };
  const onListKey = e => {
    const l = links(), i = l.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); l[(i + 1) % l.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); l[(i - 1 + l.length) % l.length]?.focus(); }
    if (e.key === 'Home') { e.preventDefault(); l[0]?.focus(); }
    if (e.key === 'End') { e.preventDefault(); l.at(-1)?.focus(); }
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); btn.current.focus(); }
    if (e.key === 'Tab' && !e.shiftKey && i === l.length - 1) setOpen(false);
  };
  const id = `dd-${index}`;
  return (
    <li ref={li} className={open ? 'open' : ''}
      onMouseEnter={() => { clearTimeout(hoverT.current); setOpen(true); }}
      onMouseLeave={() => { hoverT.current = setTimeout(() => setOpen(false), 180); }}>
      <button ref={btn} type="button" className={`menu-link${childActive || isActive(item.href) ? ' active' : ''}`} aria-expanded={open} aria-controls={id}
        data-top={topIndex} onClick={() => setOpen(o => !o)} onKeyDown={onBtnKey}>
        {item.label}<Icon name="down" className="chev" />
      </button>
      <ul id={id} className="dropdown" onKeyDown={onListKey}>
        {item.href && item.href !== '#' && (
          <li><SmartLink href={item.href} newTab={item.new_tab} className={isActive(item.href) ? 'active' : ''} onClick={close}>{item.label}: overview</SmartLink></li>
        )}
        {item.children.map((c, j) => (
          <li key={j}><SmartLink href={c.href} newTab={c.new_tab} className={isActive(c.href) ? 'active' : ''} aria-current={isActive(c.href) ? 'page' : undefined} onClick={close}>{c.label}</SmartLink></li>
        ))}
      </ul>
    </li>
  );
}

export function DesktopMenu({ items }) {
  const isActive = useIsActive();
  const ref = useRef(null);
  let top = -1;
  return (
    <ul className="menu" ref={ref}>
      {items.map((it, i) => {
        if (it.style !== 'button') top++;
        return <DropdownItem key={i} item={it} index={i} topIndex={top} isActive={isActive} close={() => {}} menuRef={ref} />;
      })}
    </ul>
  );
}

export function MobileMenu({ items, open, onClose, logo }) {
  const isActive = useIsActive();
  const { openSearch } = useSite();
  const [expanded, setExpanded] = useState(-1);
  const panel = useRef(null);
  const loc = useLocation();
  useEffect(() => { onClose(); }, [loc.pathname, loc.search, loc.hash]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const ex = items.findIndex(it => it.children?.some(c => isActive(c.href)));
    setExpanded(ex);
    setTimeout(() => panel.current?.querySelector('.m-close')?.focus(), 50);
    const onKey = e => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const buttons = items.filter(i => i.style === 'button');
  return (
    <>
      <div className={`m-scrim${open ? ' open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside ref={panel} id="mobile-menu" className={`m-panel${open ? ' open' : ''}`} aria-label="Menu" aria-hidden={!open} inert={!open ? '' : undefined}>
        <div className="m-head">
          {logo ? <img src={asset(logo)} alt="Leonards Homes" width="44" height="44" /> : <b>Leonards Homes</b>}
          <button className="m-close" type="button" onClick={onClose} aria-label="Close menu">×</button>
        </div>
        <ul className="m-list">
          {items.filter(i => i.style !== 'button').map((it, i) => {
            const kids = it.children?.length > 0;
            if (it.style === 'search') {
              // Opens the "Find a property" popup instead of an accordion
              return (
                <li key={i}>
                  <button type="button" className="m-searchbtn" aria-haspopup="dialog"
                    onClick={() => { onClose(); setTimeout(() => openSearch(it.children || []), 60); }}>
                    <span className="ic"><Icon name="search" size={18} /></span>
                    <span><b>{it.label}</b><small>Search homes, land &amp; short stays</small></span>
                    <Icon name="right" size={18} />
                  </button>
                </li>
              );
            }
            return (
              <li key={i}>
                <div className="m-row">
                  {kids && !it.href
                    ? <a href="#" onClick={e => { e.preventDefault(); setExpanded(expanded === i ? -1 : i); }}>{it.label}</a>
                    : <SmartLink href={it.href} newTab={it.new_tab} className={isActive(it.href) ? 'active' : ''}>{it.label}</SmartLink>}
                  {kids && (
                    <button type="button" className="m-toggle" aria-expanded={expanded === i} aria-controls={`msub-${i}`} aria-label={`${it.label} submenu`}
                      onClick={() => setExpanded(expanded === i ? -1 : i)}><Icon name="down" /></button>
                  )}
                </div>
                {kids && (
                  <ul id={`msub-${i}`} className={`m-sub${expanded === i ? ' open' : ''}`}>
                    {it.children.map((c, j) => (
                      <li key={j}><SmartLink href={c.href} newTab={c.new_tab} className={isActive(c.href) ? 'active' : ''} tabIndex={expanded === i ? 0 : -1}>{c.label}</SmartLink></li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        <div className="m-foot">
          {buttons.map((b, i) => <SmartLink key={i} href={b.href} newTab={b.new_tab} className="btn btn-primary btn-block">{b.label}</SmartLink>)}
        </div>
      </aside>
    </>
  );
}

export function FooterMenu({ menu }) {
  if (!menu || !menu.items?.length) return null;
  const flat = menu.items.flatMap(i => [i, ...(i.children || [])]);
  return (
    <nav aria-label={menu.name}>
      <h4>{menu.name}</h4>
      <ul>{flat.map((it, i) => <li key={i}><SmartLink href={it.href} newTab={it.new_tab} className="foot-link">{it.label}</SmartLink></li>)}</ul>
    </nav>
  );
}
