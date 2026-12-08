/*
 * Live preview for the admin (loaded in an iframe beside the editor).
 * The admin posts unsaved page sections or menus here with postMessage (same origin only).
 */
import { useEffect, useState } from 'react';
import Blocks from '../Blocks';
import { Header } from '../Layout';
import { useSite } from '../SiteContext';
import { PageHero } from './shared';

export default function Preview() {
  const [msg, setMsg] = useState(null);
  const { setPreviewMenus } = useSite();
  useEffect(() => {
    const onMsg = e => {
      if (e.origin !== location.origin || e.data?.type !== 'lh-preview') return;
      setMsg(e.data);
      if (e.data.kind === 'menu') setPreviewMenus({ header: { items: e.data.items }, mobile: { items: e.data.items } });
    };
    addEventListener('message', onMsg);
    window.parent?.postMessage({ type: 'lh-preview-ready' }, location.origin);
    return () => removeEventListener('message', onMsg);
  }, [setPreviewMenus]);

  if (!msg) return <p style={{ padding: 30, color: '#4f6478' }}>Preview loading…</p>;
  if (msg.kind === 'menu') {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg,#eef9fe,#fff)' }}>
        <Header menuItems={msg.items} mobileItems={msg.items} forceMobileOpen={!!msg.mobileOpen} />
        <div className="container" style={{ padding: '30px 0', color: '#4f6478' }}>Hover or tab through the menu to test the dropdowns.</div>
      </div>
    );
  }
  const first = msg.sections?.[0];
  return (
    <>
      {first?.type !== 'hero' && <PageHero title={msg.title || 'Untitled page'} />}
      <Blocks sections={msg.sections || []} preview />
    </>
  );
}
