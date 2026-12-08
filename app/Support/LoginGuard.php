<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Brute-force protection for the staff and member logins. Three limits apply together:
 *   - 5 wrong passwords per email + IP in 15 minutes       (normal typos)
 *   - 20 wrong passwords per IP in 1 hour, any email        (password spraying across many accounts)
 *   - 15 wrong passwords per account in 1 hour, any IP      (one account attacked from many IPs)
 * A successful login clears only the email + IP counter, so an attacker can't reset the others.
 */
class LoginGuard
{
    private static function keys(string $area, string $email, Request $r): array
    {
        return [
            [$area . ':pair:' . sha1($email . '|' . $r->ip()), 5, 900],
            [$area . ':ip:' . sha1((string) $r->ip()), 20, 3600],
            [$area . ':acct:' . sha1($email), 15, 3600],
        ];
    }

    /** Message to show if any limit is reached, otherwise null. */
    public static function blocked(string $area, string $email, Request $r): ?string
    {
        foreach (self::keys($area, $email, $r) as [$key, $max]) {
            if (RateLimiter::tooManyAttempts($key, $max)) {
                $mins = max(1, (int) ceil(RateLimiter::availableIn($key) / 60));
                return "Too many sign-in attempts. Please try again in $mins minute" . ($mins === 1 ? '' : 's') . ' or reset your password.';
            }
        }
        return null;
    }

    /** Count a failed attempt. Returns true when this failure locked the account (any IP). */
    public static function failed(string $area, string $email, Request $r): bool
    {
        $locked = false;
        foreach (self::keys($area, $email, $r) as [$key, $max, $decay]) {
            RateLimiter::hit($key, $decay);
            if (str_contains($key, ':acct:') && RateLimiter::attempts($key) === $max) $locked = true;
        }
        return $locked;
    }

    public static function succeeded(string $area, string $email, Request $r): void
    {
        RateLimiter::clear(self::keys($area, $email, $r)[0][0]);
    }
}
