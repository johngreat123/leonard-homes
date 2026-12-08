<?php

namespace App\Http\Controllers;

use App\Models\Member;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;

abstract class Controller
{
    protected function staff(): ?User { return Auth::guard('web')->user(); }
    protected function member(): ?Member { return Auth::guard('member')->user(); }

    protected function fail(string $msg, int $code = 400)
    {
        abort(response()->json(['error' => $msg], $code));
    }

    /** Throttle by key: max $max hits per $seconds. */
    protected function throttle(string $key, int $max, int $seconds, string $msg = 'Too many attempts. Please wait a few minutes and try again.'): void
    {
        if (RateLimiter::tooManyAttempts($key, $max)) $this->fail($msg, 429);
        RateLimiter::hit($key, $seconds);
    }

    /** Public URL for a stored image path (uploads/...) or pass-through for full URLs. */
    public static function img(?string $p): ?string
    {
        if (!$p) return null;
        return preg_match('~^https?://~', $p) ? $p : url($p);
    }
}
