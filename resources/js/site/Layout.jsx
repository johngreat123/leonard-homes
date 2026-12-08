import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { asset } from '../shared/api';
import { Icon, WaIcon } from '../shared/icons';
import { DesktopMenu, FooterMenu, MobileMenu } from './Menu';
import CookieBanner from './CookieBanner';
import { EnquiryModal, Lightbox, SafetyNotice, Socials, TourModal } from './components';
import { SearchSheet } from './PropertySearch';
import PromoPopup from '../shared/Promo';
import { useSite } from './SiteContext';

const tel = v => 'tel:' + String(v || '').replace(/\s/g, '');

/** Scroll to top (or to #anchor) on navigation and report the page view to analytics. */
function ScrollManager() {
  const loc = useLocation();
  useEffect(() => {
    let tries = 0, t;
    const go = () => {
      if (loc.hash) {
        const el = document.getElementById(decodeURIComponent(loc.hash.slice(1)));
        if (el) return el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (tries++ < 20) t = setTimeout(go, 100);
      } else scrollTo({ top: 0 });
    };
    go();
    const pid = (loc.pathname.match(/^\/property\/(\d+)/) || [])[1];
    window.__lhPage = { propertyId: pid };
    const pv = setTimeout(() => window.dispatchEvent(new CustomEvent('lh:pageview', { detail: { propertyId: pid } })), 300);
    return () => { clearTimeout(t); clearTimeout(pv); };
  }, [loc.pathname, loc.search, loc.hash]);
  return null;
}

export function Header({ menuItems, mobileItems, forceMobileOpen }) {
  const { settings } = useSite();
  const [open, setOpen] = useState(!!forceMobileOpen);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const f = () => setScrolled(scrollY > 10);
    addEventListener('scroll', f, { passive: true }); f();
    return () => removeEventListener('scroll', f);
  }, []);
  useEffect(() => { if (forceMobileOpen !== undefined) setOpen(forceMobileOpen); }, [forceMobileOpen]);
  const logo = settings.logo;
  return (
    <>
      <header className={`site-header${scrolled ? ' scrolled' : ''}`}>
        <div className="bar">
          <nav className="container nav" aria-label="Main">
            <Link to="/" className="brand" aria-label="Leonards Homes, home">
              {logo && <img src={asset(logo)} alt="" width="52" height="52" />}
              <strong>LEONARDS<span>HOMES</span></strong>
            </Link>
            <DesktopMenu items={menuItems} />
            <button className="burger" type="button" aria-label="Open menu" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen(true)}>
              <span /><span /><span />
            </button>
          </nav>
        </div>
      </header>
      <MobileMenu items={mobileItems} open={open} onClose={() => setOpen(false)} logo={logo} />
    </>
  );
}

export default function Layout() {
  const { settings: s, menus, notice } = useSite();
  const [top, setTop] = useState(false);
  const bar = useRef(null);
  useEffect(() => {
    const f = () => {
      setTop(scrollY > 700);
      if (bar.current) bar.current.style.width = Math.min(100, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight) * 100) + '%';
    };
    addEventListener('scroll', f, { passive: true }); f();
    return () => removeEventListener('scroll', f);
  }, []);
  const header = menus.header?.items || [];
  const mobile = menus.mobile?.items?.length ? menus.mobile.items : header;
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp}?text=${encodeURIComponent('Hello Leonards Homes, I would like to enquire about a property.')}` : null;

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <div className="progress" ref={bar} aria-hidden="true" />
      <ScrollManager />
      <div className="topbar">
        <div className="container">
          <div>
            {s.phone1 && <a href={tel(s.phone1)}>{s.phone1}</a>}
            {s.phone2 && <> &nbsp;•&nbsp; <a href={tel(s.phone2)}>{s.phone2}</a></>}
            {s.email && <span className="hide-sm"> &nbsp;•&nbsp; <a href={`mailto:${s.email}`}>{s.email}</a></span>}
          </div>
          <div className="links">
            {['facebook', 'instagram', 'youtube', 'tiktok'].filter(k => s[k]).map(k => <a key={k} href={s[k]} target="_blank" rel="noopener noreferrer">{k[0].toUpperCase() + k.slice(1)}</a>)}
          </div>
        </div>
      </div>
      <Header menuItems={header} mobileItems={mobile} />

      <main id="main" tabIndex={-1}><Outlet /></main>

      <footer className="footer">
        <div className="container foot-grid">
          <div>
            <Link to="/" className="foot-brand">{s.logo ? <img src={asset(s.logo)} alt="Leonards Homes" height="46" /> : <b>Leonards Homes</b>}</Link>
            <p>{s.footer_text}</p>
            <Socials s={s} />
          </div>
          <FooterMenu menu={menus.footer_1} />
          <FooterMenu menu={menus.footer_2} />
          <div>
            <h4>Contact</h4>
            <ul>
              {s.address && <li>{s.address}</li>}
              {s.phone1 && <li><a href={tel(s.phone1)}>{s.phone1}</a></li>}
              {s.phone2 && <li><a href={tel(s.phone2)}>{s.phone2}</a></li>}
              {s.email && <li><a href={`mailto:${s.email}`}>{s.email}</a></li>}
            </ul>
          </div>
        </div>
        <div className="container"><SafetyNotice variant="footer" /></div>
        <div className="copy-bar">
          <div className="container copy">
            <span>© {new Date().getFullYear()} {s.company_name || 'Leonards Homes'}. All rights reserved.</span>
            <span>Real estate • Construction • Property management</span>
          </div>
        </div>
      </footer>

      {wa && <a className="wa" href={wa} target="_blank" rel="noopener noreferrer" aria-label="Chat with us on WhatsApp"><WaIcon /></a>}
      <button type="button" className={`to-top${top ? ' show' : ''}`} aria-label="Back to top" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} tabIndex={top ? 0 : -1}><Icon name="up" /></button>
      {notice && <div className="update-toast" role="status">{notice}</div>}
      <CookieBanner />
      <TourModal />
      <EnquiryModal />
      <SearchSheet />
      <PromoPopup place="site" skip={/\/tour\/payment/.test(location.pathname)} />
      <Lightbox />
    </>
  );
}
