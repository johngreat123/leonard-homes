<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

/**
 * Optional bot check (Cloudflare Turnstile, free) for the public forms: enquiry, owner request, tour booking, member sign-up.
 * Turned on by setting both keys in .env:
 *   TURNSTILE_SITE_KEY=...    (public, shown to the browser)
 *   TURNSTILE_SECRET_KEY=...  (private, used only here)
 * With no keys the forms work as before (honeypot + rate limits).
 */
class Captcha
{
    public static function siteKey(): string { return (string) config('services.turnstile.site_key', ''); }
    public static function enabled(): bool { return self::siteKey() !== '' && (string) config('services.turnstile.secret_key', '') !== ''; }

    /** Returns an error message to show, or null when the check passed (or is turned off). */
    public static function check(Request $r): ?string
    {
        if (!self::enabled()) return null;
        $token = (string) $r->input('captcha', '');
        if ($token === '' || strlen($token) > 2048) return 'Please complete the "I am human" check, then send again.';
        try {
            $res = Http::asForm()->timeout(8)->post('https://challenges.cloudflare.com/turnstile/v0/siteverify', [
                'secret' => config('services.turnstile.secret_key'), 'response' => $token, 'remoteip' => $r->ip(),
            ])->json();
        } catch (\Throwable $e) {
            report($e);
            return null;    // Cloudflare unreachable: don't lock real customers out (rate limits still apply)
        }
        return !empty($res['success']) ? null : 'The "I am human" check failed or expired. Please tick it again.';
    }
}
