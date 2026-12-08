<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/**
 * Gives each area of the site its own session cookie (runs before StartSession):
 *   public website  -> lh_session  SameSite=Lax
 *   admin dashboard -> lh_staff    SameSite=Strict
 *   member area     -> lh_member   SameSite=Strict
 * All are HttpOnly, and Secure whenever the request is HTTPS.
 */
class SessionArea
{
    public function handle(Request $request, Closure $next)
    {
        $path = trim($request->path(), '/');
        [$cookie, $sameSite] = match (true) {
            str_starts_with($path, 'admin') || str_starts_with($path, 'api/admin')     => ['lh_staff', 'strict'],
            str_starts_with($path, 'account') || str_starts_with($path, 'api/account') => ['lh_member', 'strict'],
            default                                                                    => ['lh_session', 'lax'],
        };
        config([
            'session.cookie'    => $cookie,
            'session.same_site' => $sameSite,
            'session.http_only' => true,
            'session.secure'    => $request->isSecure(),
        ]);
        $request->attributes->set('area', $cookie);
        return $next($request);
    }
}
