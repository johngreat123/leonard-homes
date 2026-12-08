<?php

namespace App\Http\Middleware;

use App\Support\Perms;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * Requires a logged-in, active staff user. Optional section check: ->middleware('staff:tours')
 * Logs out after 2 hours of inactivity (same rule as the original dashboard).
 */
class StaffOnly
{
    public function handle(Request $request, Closure $next, ?string $section = null)
    {
        $user = Auth::guard('web')->user();
        if (!$user || !$user->active) {
            return response()->json(['error' => 'Please log in.'], 401);
        }
        $last = (int) $request->session()->get('staff_last', time());
        if (time() - $last > 7200) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            return response()->json(['error' => 'Your session expired. Please log in again.'], 401);
        }
        $request->session()->put('staff_last', time());
        if ($section && !Perms::can($user, $section)) {
            return response()->json(['error' => 'You do not have permission for this section.'], 403);
        }
        return $next($request);
    }
}
