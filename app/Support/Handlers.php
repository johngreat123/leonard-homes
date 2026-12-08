<?php

namespace App\Support;

use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Property handlers: the staff member responsible for a property (receives its enquiries and tours,
 * and is the one who contacts the owner).
 *   - assign():  set / change the handler, pass on open unassigned enquiries and tours, notify handler + owner
 *   - auto():    pick a handler automatically (setting "handler_auto"): the active agent with the fewest
 *                live properties, else the fallback person ("handler_default")
 */
class Handlers
{
    /** Staff who can be handlers: active, not the hidden developer account. */
    public static function candidates()
    {
        return DB::table('users')->where('active', 1)->where('role', '!=', 'developer');
    }

    public static function pick(): ?int
    {
        $agents = self::candidates()->where('role', 'agent')->pluck('id');
        if ($agents->isNotEmpty()) {
            $load = DB::table('properties')->whereIn('handler_id', $agents)->where('status', '!=', 'hidden')
                ->selectRaw('handler_id, COUNT(*) n')->groupBy('handler_id')->pluck('n', 'handler_id');
            return (int) $agents->sortBy(fn ($id) => [(int) ($load[$id] ?? 0), $id])->first();
        }
        $fallback = (int) Settings::get('handler_default', 0);
        return $fallback && self::candidates()->where('id', $fallback)->exists() ? $fallback : null;
    }

    /** Automatic assignment for a property that has no handler yet (only when switched on). */
    public static function auto(int $propertyId): ?int
    {
        if (Settings::get('handler_auto', '1') !== '1') return null;
        if (DB::table('properties')->where('id', $propertyId)->value('handler_id')) return null;
        $id = self::pick();
        if ($id) self::assign($propertyId, $id, true);
        return $id;
    }

    /**
     * Set the handler. Open enquiries (new / contacted / viewing) and upcoming tours for this property that
     * nobody has picked up yet move to the new handler. Returns how many were passed on.
     */
    public static function assign(int $propertyId, ?int $userId, bool $auto = false): int
    {
        $p = DB::table('properties')->where('id', $propertyId)->first();
        if (!$p || (int) $p->handler_id === (int) $userId) return 0;
        DB::table('properties')->where('id', $propertyId)->update(['handler_id' => $userId]);
        if (!$userId) return 0;

        $moved = DB::table('leads')->where('property_id', $propertyId)->whereNull('assigned_to')->whereIn('status', ['new', 'contacted', 'viewing'])->update(['assigned_to' => $userId])
            + DB::table('tour_bookings')->where('property_id', $propertyId)->whereNull('assigned_to')->whereIn('status', ['requested', 'confirmed'])
                ->where('tour_date', '>=', today()->toDateString())->update(['assigned_to' => $userId]);

        $h = DB::table('users')->where('id', $userId)->first(['id', 'name']);
        $me = Auth::guard('web')->id();
        if ($h && (int) $h->id !== (int) $me) {
            Realtime::publish('properties', ['action' => 'assigned', 'id' => $propertyId,
                'toast' => "You are now handling \"{$p->title}\"" . ($auto ? ' (assigned automatically)' : '') . ': enquiries and tours for it come to you'
                    . ($moved ? " ($moved open request" . ($moved === 1 ? '' : 's') . ' passed to you)' : '')], 'user', $h->id);
        }
        if ($h && $p->posted_by === 'member' && $p->member_id) {
            $first = explode(' ', trim($h->name))[0];
            Realtime::member((int) $p->member_id, 'listing', ['id' => $propertyId, 'toast' => "$first from Leonards Homes is now handling \"{$p->title}\" and will contact you about it"]);
        }
        Realtime::staff('properties', ['action' => 'handler', 'id' => $propertyId]);
        if ($moved) { Realtime::staff('leads', ['action' => 'assigned', 'id' => 0]); Realtime::staff('tours', ['action' => 'assigned', 'id' => 0]); }
        return $moved;
    }
}
