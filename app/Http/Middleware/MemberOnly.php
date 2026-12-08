<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/** Requires a logged-in, active member (public account). */
class MemberOnly
{
    public function handle(Request $request, Closure $next)
    {
        $m = Auth::guard('member')->user();
        if (!$m || !$m->active) {
            return response()->json(['error' => 'Please log in to your account.'], 401);
        }
        return $next($request);
    }
}
