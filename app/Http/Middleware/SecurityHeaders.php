<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/**
 * Browser security headers on every Laravel response (works on Apache, Nginx and shared hosting).
 *  - Content-Security-Policy: scripts only from this site (+ Cloudflare Turnstile), frames only from
 *    Google Maps / YouTube / Turnstile, nothing may frame the site except itself, no plugins, forms post only here.
 *    So even if some HTML slipped through, an injected <script> or off-site form would not run.
 *    The website and member area (not the admin) also allow Paystack's payment popup.
 *  - Strict-Transport-Security once the site is served over HTTPS (browsers then refuse plain HTTP).
 *  - Permissions-Policy: no camera / microphone / geolocation / payment APIs for any page.
 * The CSP is skipped while the Vite dev server is running (npm run dev), which needs inline scripts.
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next)
    {
        $response = $next($request);
        $h = $response->headers;

        $h->set('X-Content-Type-Options', 'nosniff');
        $h->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $h->set('X-Frame-Options', 'SAMEORIGIN');
        $h->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
        // Paystack's popup (tour booking fee) runs on the website and the member area, never in the admin.
        // Some banks open their card approval page in a new window that must report back, hence allow-popups.
        $pay = !$request->is('admin', 'admin/*', 'api/*');
        $h->set('Cross-Origin-Opener-Policy', $pay ? 'same-origin-allow-popups' : 'same-origin');

        if ($request->isSecure()) {
            $h->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        if (!is_file(public_path('hot')) && !$h->has('Content-Security-Policy')) {
            $csp = [
                "default-src 'self'",
                "script-src 'self' https://challenges.cloudflare.com" . ($pay ? ' https://js.paystack.co' : ''),
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
                "font-src 'self' data: https://fonts.gstatic.com",
                "img-src 'self' data: blob: https:",
                "media-src 'self' blob:",
                "frame-src 'self' https://www.google.com https://www.youtube-nocookie.com https://www.youtube.com https://challenges.cloudflare.com" . ($pay ? ' https://checkout.paystack.com' : ''),
                "connect-src 'self'" . ($pay ? ' https://api.paystack.co' : ''),
                "worker-src 'self' blob:",
                "object-src 'none'",
                "base-uri 'self'",
                "form-action 'self'",
                "frame-ancestors 'self'",
            ];
            if ($request->isSecure()) $csp[] = 'upgrade-insecure-requests';
            $h->set('Content-Security-Policy', implode('; ', $csp));
        }
        return $response;
    }
}
