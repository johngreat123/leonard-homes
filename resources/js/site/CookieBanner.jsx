/* Cookie consent banner (glass, bottom of screen): Accept all / Reject non-essential / Customise. */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { readConsent, saveConsent, startAnalytics } from './consent';
import { useSite, isPreview } from './SiteContext';

export const openCookieSettings = () => window.dispatchEvent(new Event('lh:cookie-settings'));

export default function CookieBanner() {
  const { settings } = useSite();
  const version = settings.cookie_policy_version || '1.0';
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (isPreview()) return;
    const c = readConsent();
    if (c && c.analytics) startAnalytics();
    if (!c || (settings.cookie_policy_version && c.v !== version)) setOpen(true);   // new policy version: ask again
    const reopen = () => { const cur = readConsent(); setAnalytics(!!cur?.analytics); setCustom(true); setOpen(true); };
    addEventListener('lh:cookie-settings', reopen);
    return () => removeEventListener('lh:cookie-settings', reopen);
  }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (open) setTimeout(() => box.current?.querySelector('button')?.focus({ preventScroll: true }), 60); }, [open, custom]);

  if (!open) return null;
  const done = (choice, a) => { saveConsent({ analytics: a, choice, version }); setOpen(false); setCustom(false); };

  return (
    <div ref={box} className="cookie glass" role="dialog" aria-modal="false" aria-labelledby="ck-title" aria-describedby="ck-desc">
      <h2 id="ck-title">Your privacy, your choice</h2>
      <p id="ck-desc">We use essential cookies to make this website work. With your permission we also use our own analytics cookies to
        understand which pages and properties people find useful. No data goes to advertisers. Read our <Link to="/cookies">Cookie Policy</Link> and <Link to="/privacy">Privacy Policy</Link>.</p>
      {custom && (
        <div className="cookie-opts">
          <div className="cookie-opt">
            <div><b>Essential</b><small>Security, forms and your cookie choice. Always on.</small></div>
            <label className="switch"><input type="checkbox" checked disabled aria-label="Essential cookies (always on)" /><i /></label>
          </div>
          <div className="cookie-opt">
            <div><b>Analytics</b><small>Anonymous visits, pages and clicks, measured on our own server.</small></div>
            <label className="switch"><input type="checkbox" checked={analytics} onChange={e => setAnalytics(e.target.checked)} aria-label="Analytics cookies" /><i /></label>
          </div>
        </div>
      )}
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={() => done('accept_all', true)}>Accept all</button>
        <button type="button" className="btn btn-outline" onClick={() => done('reject_non_essential', false)}>Reject non-essential</button>
        {custom
          ? <button type="button" className="btn btn-ink" onClick={() => done('custom', analytics)}>Save my choice</button>
          : <button type="button" className="btn btn-glass" onClick={() => setCustom(true)}>Customise</button>}
      </div>
    </div>
  );
}
