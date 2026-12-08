/*
 * Optional "I am human" check (Cloudflare Turnstile) for public forms.
 * Shown only when TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY are set in .env (the page then carries
 * <meta name="lh-captcha">). Put <Captcha /> inside a <form>: it adds a hidden field named "captcha"
 * that FormData picks up. Tokens work once, so call resetCaptcha() after every submit.
 */
import { useEffect, useRef } from 'react';

const SITE_KEY = document.querySelector('meta[name="lh-captcha"]')?.content || '';
const widgets = new Set();
let loader = null;

function load() {
  loader ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.onload = () => resolve(window.turnstile); s.onerror = reject;
    document.head.appendChild(s);
  });
  return loader;
}

export const captchaOn = !!SITE_KEY;

export function resetCaptcha() {
  widgets.forEach(id => { try { window.turnstile?.reset(id); } catch (e) { /* removed */ } });
}

export default function Captcha() {
  const box = useRef(null);
  useEffect(() => {
    if (!SITE_KEY) return undefined;
    let id = null, gone = false;
    load().then(ts => {
      if (gone || !box.current) return;
      const dark = document.documentElement.dataset.theme === 'dark';
      id = ts.render(box.current, { sitekey: SITE_KEY, 'response-field-name': 'captcha', theme: dark ? 'dark' : 'light', size: 'flexible' });
      widgets.add(id);
    }).catch(() => { loader = null; });
    return () => { gone = true; if (id !== null) { widgets.delete(id); try { window.turnstile?.remove(id); } catch (e) { /* ignore */ } } };
  }, []);
  if (!SITE_KEY) return null;
  return <div ref={box} className="captcha-box" style={{ margin: '4px 0 12px', minHeight: 65 }} />;
}
