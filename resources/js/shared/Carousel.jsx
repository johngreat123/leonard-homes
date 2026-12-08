/*
 * Reusable, accessible carousel (Phase 1).
 *  - touch/mouse swipe, arrows, dots, keyboard (←/→/Home/End), optional thumbnails via onChange
 *  - autoplay that pauses on hover, on keyboard focus, when the tab is hidden, and with reduced motion;
 *    a visible pause/play button (WCAG 2.2.2)
 *  - lazy images: renderItem gets { near } so slides far from view don't load their images yet
 *  - aria-roledescription="carousel"/"slide", a polite live region announcing the current slide
 *  - fires a "carousel" analytics event when the visitor uses it
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './icons';
import { reducedMotion } from './api';

export const track = (n, m = {}, extra = {}) => window.dispatchEvent(new CustomEvent('lh:track', { detail: { n, m, ...extra } }));

const Carousel = forwardRef(function Carousel({
  items, renderItem, label = 'Carousel', className = '', autoplay = 0, arrows = true, dots = true,
  counter = false, loop = true, onChange, initial = 0, slideLabel, keyProp = 'id',
}, ref) {
  const n = items.length;
  const [index, setIndex] = useState(Math.min(initial, Math.max(0, n - 1)));
  const [visited, setVisited] = useState(() => new Set([0, 1, n - 1]));
  // Slides by itself. Pauses only while a keyboard user is inside it, while dragging, when the tab is hidden,
  // when off screen, or when the visitor presses the pause button (reduced-motion users get instant, non-animated slides).
  const [playing, setPlaying] = useState(autoplay > 0);
  const [hover, setHover] = useState(false);
  const [visible, setVisible] = useState(true);
  const root = useRef(null);
  const [focus, setFocus] = useState(false);
  const [offset, setOffset] = useState(0);
  const [drag, setDrag] = useState(null);
  const track$ = useRef(null);
  const moved = useRef(false);
  const userAction = useRef(false);

  const go = useCallback((i, byUser = true) => {
    if (!n) return;
    let next = i;
    if (loop) next = (i + n) % n; else next = Math.max(0, Math.min(n - 1, i));
    userAction.current = byUser;
    setIndex(next);
  }, [n, loop]);

  useImperativeHandle(ref, () => ({ go, get index() { return index; } }), [go, index]);

  // Position the track on the current slide (works for full-width and "peek" card carousels)
  const measure = useCallback(() => {
    const el = track$.current?.children[index];
    setOffset(el ? el.offsetLeft - (track$.current.children[0]?.offsetLeft || 0) : 0);
  }, [index]);
  useLayoutEffect(measure, [measure, n]);
  useEffect(() => { addEventListener('resize', measure); return () => removeEventListener('resize', measure); }, [measure]);

  useEffect(() => {
    setVisited(v => new Set([...v, index, (index + 1) % n, (index - 1 + n) % n]));
    onChange?.(index);
    if (userAction.current) { track('carousel', { label, to: index + 1 }); userAction.current = false; }
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Autoplay
  useEffect(() => {
    if (!root.current || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(e => setVisible(e[0].isIntersecting), { threshold: .2 });
    io.observe(root.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || !autoplay || focus || drag || !visible || n < 2) return;
    const t = setTimeout(() => { if (!document.hidden) go(index + 1, false); }, hover ? autoplay * 1.6 : autoplay);
    return () => clearTimeout(t);
  }, [playing, hover, focus, drag, visible, index, n, autoplay, go]);

  // Swipe
  const onPointerDown = e => {
    if (n < 2 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    setDrag({ x: e.clientX, y: e.clientY, dx: 0, id: e.pointerId, axis: null });
    moved.current = false;
  };
  const onPointerMove = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    let axis = drag.axis;
    if (!axis && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (axis === 'x') { moved.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); }
    setDrag({ ...drag, dx: axis === 'x' ? dx : 0, axis });
  };
  const onPointerUp = () => {
    if (!drag) return;
    const w = track$.current?.children[index]?.offsetWidth || 300;
    if (drag.dx < -Math.min(60, w * .15)) go(index + 1);
    else if (drag.dx > Math.min(60, w * .15)) go(index - 1);
    setDrag(null);
  };
  const onClickCapture = e => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } };

  const onKeyDown = e => {
    const k = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: n - 1 }[e.key];
    if (k === undefined || e.target.closest('input,textarea,select')) return;
    e.preventDefault();
    go(k);
  };

  if (!n) return null;
  const autoplayOn = playing && autoplay > 0;
  const live = autoplayOn && !focus ? 'off' : 'polite';

  return (
    <section ref={root} className={`carousel ${className}${reducedMotion() ? ' rm' : ''}`} aria-roledescription="carousel" aria-label={label}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onFocus={e => { if (e.target.matches(':focus-visible')) setFocus(true); }} onBlur={e => !e.currentTarget.contains(e.relatedTarget) && setFocus(false)}
      onKeyDown={onKeyDown}>
      {autoplay > 0 && n > 1 && (
        <button type="button" className="car-pause" onClick={() => setPlaying(p => !p)} aria-label={autoplayOn ? 'Pause slideshow' : 'Play slideshow'}>
          <Icon name={autoplayOn ? 'pause' : 'play'} />
        </button>
      )}
      <div className="car-viewport" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp} onClickCapture={onClickCapture}>
        <div ref={track$} className={`car-track${drag?.axis === 'x' ? ' dragging' : ''}`} aria-live={live}
          style={{ transform: `translate3d(${-offset + (drag?.dx || 0)}px,0,0)` }}>
          {items.map((it, i) => (
            <div key={it?.[keyProp] ?? i} className="car-slide" role="group" aria-roledescription="slide"
              aria-label={slideLabel ? slideLabel(it, i) : `${i + 1} of ${n}`} aria-hidden={i !== index && !className.includes('card-carousel') ? 'true' : undefined}
              inert={i !== index && !className.includes('card-carousel') ? '' : undefined}>
              {renderItem(it, i, { active: i === index, near: visited.has(i) })}
            </div>
          ))}
        </div>
      </div>
      {arrows && n > 1 && <>
        <button type="button" className="car-arrow car-prev" onClick={() => go(index - 1)} disabled={!loop && index === 0} aria-label="Previous slide"><Icon name="left" /></button>
        <button type="button" className="car-arrow car-next" onClick={() => go(index + 1)} disabled={!loop && index === n - 1} aria-label="Next slide"><Icon name="right" /></button>
      </>}
      {dots && n > 1 && n <= 12 && (
        <div className="car-dots">
          {items.map((_, i) => (
            <button type="button" key={i} className="car-dot" aria-label={`Go to slide ${i + 1}`} aria-current={i === index ? 'true' : 'false'} onClick={() => go(i)} />
          ))}
        </div>
      )}
      {counter && n > 1 && <span className="car-count" aria-hidden="true">{index + 1} / {n}</span>}
    </section>
  );
});
export default Carousel;

/** Show a grid on wide screens and a swipeable card carousel on phones. */
export function useIsMobile(q = '(max-width: 600px)') {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const f = () => setM(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [q]);
  return m;
}
