/* "A new version is available": an open tab keeps running the code it loaded, so after a new build it would show
 * (and save with) old screens. Compares the build id in the page with the server's, on focus and every 2 minutes. */
import { useEffect, useState } from 'react';
import { BASE } from './api';

export default function UpdateBanner() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    const mine = document.querySelector('meta[name="lh-build"]')?.content;
    if (!mine || mine === 'dev') return;
    let last = 0;
    const check = () => {
      if (Date.now() - last < 30000) return;
      last = Date.now();
      fetch(`${BASE}/api/build`, { cache: 'no-store', credentials: 'same-origin' }).then(r => r.ok ? r.json() : null)
        .then(r => { if (r?.build && r.build !== 'dev' && r.build !== mine) setStale(true); }).catch(() => {});
    };
    const t = setInterval(check, 120000);
    const vis = () => { if (document.visibilityState === 'visible') check(); };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', vis); };
  }, []);
  if (!stale) return null;
  return (
    <div className="upd-banner" role="alert">
      <span><b>A new version of this page is available.</b> Reload before making changes, or they may not be saved correctly.</span>
      <button type="button" onClick={() => location.reload()}>Reload now</button>
    </div>
  );
}
