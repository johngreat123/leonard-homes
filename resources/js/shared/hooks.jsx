import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from './api';

/**
 * Scroll-reveal: adds .in to [data-reveal] elements inside the ref when they enter the screen.
 * Also picks up elements that appear later (lists that load after the page, filter tabs, "load more"),
 * so nothing is left invisible. Hiding only applies once this runs (html.reveal-on), so without
 * JavaScript, or for search engines, all content stays visible.
 */
export function useReveal(deps = []) {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const show = el => el.classList.add('in');
    if (!('IntersectionObserver' in window) || reducedMotion()) {
      const all = () => root.querySelectorAll('[data-reveal]:not(.in)').forEach(show);
      all();
      const mo = new MutationObserver(all);
      mo.observe(root, { childList: true, subtree: true });
      return () => mo.disconnect();
    }
    document.documentElement.classList.add('reveal-on');
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { show(en.target); io.unobserve(en.target); }
    }), { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
    const seen = new WeakSet();
    let n = 0;
    const scan = () => root.querySelectorAll('[data-reveal]:not(.in)').forEach(el => {
      if (seen.has(el)) return;
      seen.add(el);
      el.style.transitionDelay = (n++ % 4) * 80 + 'ms';
      io.observe(el);
    });
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true, subtree: true });
    // Safety net: anything on (or above) the screen that is still hidden after 3 s is shown
    const safety = setInterval(() => root.querySelectorAll('[data-reveal]:not(.in)').forEach(el => {
      if (el.getBoundingClientRect().top < innerHeight) show(el);
    }), 3000);
    return () => { io.disconnect(); mo.disconnect(); clearInterval(safety); };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

/** Count up to a number when visible. */
export function CountUp({ value, suffix = '' }) {
  const [v, setV] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    const end = Number(value) || 0;
    if (reducedMotion()) { setV(end); return; }
    let raf, started = false;
    const run = () => {
      const t0 = performance.now();
      const step = t => { const p = Math.min(1, (t - t0) / 1300); setV(Math.round(end * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(e => { if (e[0].isIntersecting && !started) { started = true; run(); io.disconnect(); } });
    ref.current && io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value]);
  return <span ref={ref}>{v}{suffix}</span>;
}

/** Trap focus inside a dialog and restore it on close. */
export function useDialog(open, onClose) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement;
    const box = ref.current;
    const focusables = () => [...box.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])')]
      .filter(el => el.offsetParent !== null);
    setTimeout(() => (box.querySelector('[autofocus]') || focusables()[0])?.focus(), 30);
    const onKey = e => {
      if (document.documentElement.dataset.paying) return;   // Paystack's payment window is on top
      // With pop-ups stacked (a confirm inside a form), only the top-most one reacts to Esc / Tab
      const open = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (open.length && open[open.length - 1] !== box) return;
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key === 'Tab') {
        const f = focusables(); if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; prev?.focus?.(); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}
