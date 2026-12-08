/*
 * Real-time updates (Phase 7) - one EventSource per tab.
 *  - named SSE events are forwarded to subscribers by channel
 *  - automatic reconnect: the browser resumes from Last-Event-ID; if the stream is refused
 *    we back off (1s, 2s, 4s ... 30s) and after 3 failures switch to polling every 30 seconds,
 *    trying SSE again every 5 minutes
 *  - paused while the tab is hidden; on return it catches up from the last event ID
 */
import { BASE, get } from './api';

export function createRealtime({ stream, poll, channels }) {
  const subs = new Map();             // channel -> Set(fn)
  const statusSubs = new Set();
  let es = null, last = 0, fails = 0, pollTimer = null, retryTimer = null, sseRetryTimer = null, started = false, mode = 'off';

  const setStatus = s => { mode = s; statusSubs.forEach(f => f(s)); };
  const emit = (channel, data) => {
    (subs.get(channel) || []).forEach(f => { try { f(data); } catch (e) { console.error(e); } });
    (subs.get('*') || []).forEach(f => { try { f(channel, data); } catch (e) { console.error(e); } });
  };

  function close() {
    if (es) { es.close(); es = null; }
    clearTimeout(retryTimer);
  }

  function open() {
    if (document.hidden || !started) return;
    close();
    stopPolling();
    if (!('EventSource' in window)) return startPolling();
    es = new EventSource(`${BASE}/api/${stream}${last ? `?last=${last}` : ''}`, { withCredentials: true });
    es.onopen = () => { fails = 0; setStatus('live'); };
    es.onerror = () => {
      if (!es) return;
      if (es.readyState === EventSource.CLOSED) {      // refused (e.g. logged out, proxy blocks SSE)
        close();
        fails++;
        if (fails >= 3) startPolling();
        else retryTimer = setTimeout(open, Math.min(30000, 1000 * 2 ** fails));
      } else {
        setStatus('reconnecting');                      // normal: server closes every ~55s, browser reconnects
      }
    };
    const listen = ch => es.addEventListener(ch, e => {
      if (e.lastEventId) last = Math.max(last, +e.lastEventId || 0);
      let data = {};
      try { data = JSON.parse(e.data); } catch (err) { /* ignore */ }
      emit(ch, data);
    });
    ['hello', ...channels].forEach(listen);   // "hello" carries the stream's starting event ID
  }

  async function pollOnce() {
    try {
      const r = await get(`${poll}?last=${last}`);
      last = Math.max(last, r.last || 0);
      (r.events || []).forEach(e => emit(e.channel, e.data));
      if (r.visitors !== undefined) emit('visitors', { count: r.visitors });
      setStatus('polling');
    } catch (e) {
      setStatus('offline');
    }
  }
  function startPolling() {
    close();
    if (pollTimer) return;
    setStatus('polling');
    pollOnce();
    pollTimer = setInterval(() => !document.hidden && pollOnce(), 30000);
    clearTimeout(sseRetryTimer);
    sseRetryTimer = setTimeout(() => { fails = 0; open(); }, 5 * 60 * 1000);   // try SSE again later
  }
  function stopPolling() { clearInterval(pollTimer); pollTimer = null; }

  const onVisibility = () => {
    if (document.hidden) { close(); stopPolling(); setStatus('paused'); }
    else if (started) open();
  };

  return {
    start() {
      if (started) return;
      started = true;
      document.addEventListener('visibilitychange', onVisibility);
      addEventListener('online', open);
      open();
    },
    stop() {
      started = false; close(); stopPolling();
      document.removeEventListener('visibilitychange', onVisibility);
      removeEventListener('online', open);
      setStatus('off');
    },
    on(channel, fn) {
      if (!subs.has(channel)) subs.set(channel, new Set());
      subs.get(channel).add(fn);
      return () => subs.get(channel).delete(fn);
    },
    onStatus(fn) { statusSubs.add(fn); fn(mode); return () => statusSubs.delete(fn); },
    get status() { return mode; },
  };
}
