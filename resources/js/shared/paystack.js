/*
 * Paystack's payment window as a popup on our own page (website booking form + member area).
 *
 * The server starts the payment (amount, reference, customer) and sends a one-time access_code, so no public key
 * and no amount ever come from the browser. What the popup reports is only a hint that it closed: whether the fee
 * is paid is always decided by the server (GET tours/payment/verify, which asks Paystack).
 * If Paystack's script or window can't load (ad blocker, bad connection), we open the same checkout as a full page.
 * The addresses used here are allowed in app/Http/Middleware/SecurityHeaders.php.
 */
import { get } from './api';

const SRC = 'https://js.paystack.co/v2/inline.js';
const SCRIPT_WAIT = 10000, WINDOW_WAIT = 20000;
let loader = null, popup = null;

/** Load Paystack's script (once). Call early, e.g. when "Pay now" is chosen, so the window opens quickly. */
export function loadPaystack() {
  loader ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const bad = () => { clearTimeout(t); s.remove(); reject(new Error('Paystack did not load')); };
    const t = setTimeout(bad, SCRIPT_WAIT);
    s.src = SRC; s.async = true; s.onerror = bad;
    s.onload = () => { clearTimeout(t); window.PaystackPop ? resolve() : bad(); };
    document.head.appendChild(s);
  }).catch(e => { loader = null; throw e; });
  return loader;
}

/**
 * Open the payment window. Resolves when it is closed: 'success' (Paystack says paid), 'closed' (no payment, or not
 * finished yet) or 'redirect' (the browser is leaving for Paystack's full page).
 */
export async function openPaystack({ access_code: code, pay_url: url }) {
  const redirect = () => { location.assign(url); return 'redirect'; };
  if (!code) return redirect();
  try { await loadPaystack(); popup ??= new window.PaystackPop(); } catch { return redirect(); }

  return new Promise(resolve => {
    let done = false, shown = false;
    const root = document.documentElement;
    const finish = how => {
      if (done) return;
      done = true; clearTimeout(timer); delete root.dataset.paying;
      resolve(how);
    };
    const giveUp = () => { if (done) return; finish('redirect'); try { popup.cancelTransaction(); } catch { /* not open */ } redirect(); };
    const timer = setTimeout(() => { if (!shown) giveUp(); }, WINDOW_WAIT);
    root.dataset.paying = '1';   // useDialog leaves Esc / Tab alone while Paystack's window is on top
    const failed = () => { if (!shown) giveUp(); else finish('closed'); };
    try {
      const tx = popup.resumeTransaction(code, {
        onLoad: () => { shown = true; clearTimeout(timer); popup.checkoutIframe?.focus?.(); },
        onSuccess: () => finish('success'),
        onCancel: () => finish('closed'),
        onError: failed,
      });
      tx?.catch?.(failed);
    } catch { failed(); }
  });
}

/** Ask the server for the result, again every few seconds while Mobile Money is still being approved. */
export async function paymentResult(reference, tries = 6, gap = 5000) {
  for (let i = 1; ; i++) {
    const r = await get('tours/payment/verify?reference=' + encodeURIComponent(reference));
    if (r.paid || r.attempt_status !== 'pending' || i >= tries) return r;
    await new Promise(ok => setTimeout(ok, gap));
  }
}
