<?php

namespace App\Support;

use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Real-time event queue (Phase 7). Every write in the API calls publish(); the SSE streams
 * (StreamController) read new rows and forward each one only to people allowed to see it.
 *
 * Audiences:
 *   staff  - staff who can open $channel's admin section (agents: only their own leads/tours)
 *   user   - one staff user (audience_id = users.id)
 *   member - one member (audience_id = members.id)
 *   public - everyone, including website visitors (never personal data)
 */
class Realtime
{
    public static function publish(string $channel, array $payload, string $audience = 'staff', $audienceId = null): void
    {
        $staff = Auth::guard('web')->user();
        if ($staff && $audience !== 'public' && $audience !== 'member') {
            $payload['by'] ??= ['id' => (int) $staff->id, 'name' => $staff->name];
        }
        DB::table('realtime_events')->insert([
            'channel'     => $channel,
            'audience'    => $audience,
            'audience_id' => $audienceId === null ? null : (string) $audienceId,
            'payload'     => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'created_at'  => now(),
        ]);
        // Occasional clean-up: keep only the last 24 hours of events
        if (random_int(1, 50) === 1) self::cleanup();
    }

    public static function staff(string $channel, array $payload): void { self::publish($channel, $payload, 'staff'); }
    /** Member events with a toast are also saved as notifications (bell / Notifications page). */
    public static function member(int $memberId, string $channel, array $payload): void
    {
        try { $nid = Notify::fromEvent($memberId, $channel, $payload); if ($nid) $payload['notification_id'] = $nid; }
        catch (\Throwable $e) { report($e); }
        self::publish($channel, $payload, 'member', $memberId);
    }
    public static function public(string $channel, array $payload): void { self::publish($channel, $payload, 'public'); }

    public static function cleanup(): int
    {
        return DB::table('realtime_events')->where('created_at', '<', now()->subDay())->delete();
    }
}
