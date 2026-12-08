<?php

namespace App\Support;

use App\Models\Member;
use Illuminate\Http\Request;
use Illuminate\Session\Store;
use Illuminate\Support\Facades\Auth;

/**
 * Reads (never writes) another area's session. Each area has its own cookie (see SessionArea):
 *   - the website (lh_session) asks "is this visitor signed in to their member account?" so a tour
 *     booked while signed in shows up under My tours;
 *   - the member area (lh_member) asks "which tours were booked in this browser?" so they can be
 *     added to the account at login.
 * Cookie values are already decrypted by EncryptCookies; the session ID is checked before use.
 */
class SessionPeek
{
    private static function store(Request $r, string $cookie): ?Store
    {
        $id = $r->cookie($cookie);
        if (!is_string($id) || !preg_match('/^[a-zA-Z0-9]{40}$/', $id)) return null;
        try {
            $store = new Store($cookie, app('session')->driver()->getHandler(), $id);
            $store->start();
            return $store;
        } catch (\Throwable $e) {
            return null;
        }
    }

    /** The active member signed in on this browser, seen from the public website. */
    public static function member(Request $r): ?Member
    {
        $s = self::store($r, 'lh_member');
        $id = $s?->get(Auth::guard('member')->getName());
        if (!$id) return null;
        $m = Member::find((int) $id);
        return $m && $m->active ? $m : null;
    }

    /** Tour booking IDs made in this browser's website session. */
    public static function websiteTours(Request $r): array
    {
        $s = self::store($r, 'lh_session');
        return array_values(array_filter(array_map('intval', (array) ($s?->get('my_tours', []) ?? []))));
    }
}
