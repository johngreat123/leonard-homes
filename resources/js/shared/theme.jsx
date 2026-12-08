/* Day / night theme for the admin and member dashboards: Light, Dark, or Auto (follows the device). */
import { useEffect, useState } from 'react';

const KEY = 'lh_theme';
const read = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch (e) { return 'auto'; } };
const mq = () => matchMedia('(prefers-color-scheme: dark)');

export function applyTheme(mode = read()) {
  const dark = mode === 'dark' || (mode === 'auto' && mq().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = dark ? '#0b1220' : '#1592e6';
}

export function useTheme() {
  const [mode, setMode] = useState(read);
  useEffect(() => {
    applyTheme(mode);
    try { localStorage.setItem(KEY, mode); } catch (e) { /* private mode */ }
    if (mode !== 'auto') return;
    const m = mq(), f = () => applyTheme('auto');
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [mode]);
  const next = { light: 'dark', dark: 'auto', auto: 'light' }[mode];
  return { mode, setMode, cycle: () => setMode(next), next };
}

/** Icon button that cycles Light → Dark → Auto. `Icon` is the app's icon component. */
export function ThemeToggle({ Icon, className = 'icon-btn' }) {
  const { mode, cycle, next } = useTheme();
  const label = { light: 'Day mode', dark: 'Night mode', auto: 'Auto (device setting)' };
  return (
    <button type="button" className={`${className} theme-btn`} onClick={cycle} title={`${label[mode]}. Click for ${label[next].toLowerCase()}`}
      aria-label={`Theme: ${label[mode]}. Switch to ${label[next]}`}>
      <Icon n={mode === 'light' ? 'sun' : mode === 'dark' ? 'moon' : 'monitor'} />
    </button>
  );
}

applyTheme();
