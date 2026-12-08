<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Saved notifications for members (owners, agents, developers, buyers).
 *  - Automatic alerts: every Realtime::member() event that carries a "toast" is also saved here
 *    (listing approved, interest in a listing, tour changes, payments), so nothing is lost offline.
 *  - Campaigns: messages written by staff in Admin › Notifications, sent now or at a scheduled time
 *    to all members, owners, buyers, member types or hand-picked members.
 */
class Notify
{
    public const KINDS = ['listing', 'interest', 'tour', 'payment', 'promotion', 'announcement', 'update', 'system'];
    public const TYPES = ['owner', 'agent', 'developer', 'buyer'];

    /** Save one notification and push it live. Returns its id. */
    public static function member(int $memberId, string $kind, string $title, ?string $body = null, ?string $url = null, bool $push = true): int
    {
        $id = (int) DB::table('notifications')->insertGetId([
            'member_id' => $memberId, 'kind' => in_array($kind, self::KINDS, true) ? $kind : 'system',
            'title' => mb_substr($title, 0, 255), 'body' => $body, 'url' => $url ? mb_substr($url, 0, 500) : null, 'created_at' => now(),
        ]);
        if ($push) Realtime::publish('notify', ['id' => $id, 'kind' => $kind, 'title' => $title, 'toast' => $title, 'url' => $url], 'member', $memberId);
        return $id;
    }

    /** Called by Realtime::member(): channel + payload -> saved alert (kind and link inside the member area). */
    public static function fromEvent(int $memberId, string $channel, array $payload): ?int
    {
        if (empty($payload['toast'])) return null;
        [$kind, $url] = match ($channel) {
            'listing' => ['listing', isset($payload['id']) ? "/account/listings/{$payload['id']}/edit" : '/account/listings'],
            'inbox'   => ['interest', '/account/inbox'],
            'tours'   => [($payload['action'] ?? '') === 'paid' ? 'payment' : 'tour', '/account/tours'],
            default   => ['system', null],
        };
        return self::member($memberId, $kind, (string) $payload['toast'], null, $url, false);
    }

    /* ---------------- Campaign audiences ---------------- */
    public static function audienceQuery(string $audience, array $types = [], array $ids = [])
    {
        $q = DB::table('members as m')->where('m.active', 1);
        switch ($audience) {
            case 'owners':
                $q->where(fn ($w) => $w->whereIn('m.type', ['owner', 'agent', 'developer'])
                    ->orWhereExists(fn ($e) => $e->from('properties')->whereColumn('properties.member_id', 'm.id')));
                break;
            case 'buyers':
                $q->where(fn ($w) => $w->where('m.type', 'buyer')
                    ->orWhereExists(fn ($e) => $e->from('tour_bookings')->whereColumn('tour_bookings.booked_by', 'm.id')));
                break;
            case 'types':
                $q->whereIn('m.type', array_values(array_intersect(self::TYPES, $types)) ?: ['-']);
                break;
            case 'selected':
                $q->whereIn('m.id', array_map('intval', $ids) ?: [0]);
                break;
        }
        return $q;
    }

    public static function audienceFor(object $c)
    {
        return self::audienceQuery($c->audience, array_filter(explode(',', (string) $c->audience_types)), (array) json_decode((string) $c->member_ids, true));
    }

    /** Deliver one campaign (claimed first, so it can never be sent twice). */
    public static function deliver(int $campaignId): int
    {
        $claimed = DB::table('notification_campaigns')->where('id', $campaignId)->whereIn('status', ['draft', 'scheduled'])->update(['status' => 'sending']);
        if (!$claimed) return 0;
        $c = DB::table('notification_campaigns')->find($campaignId);
        try {
            $q = self::audienceFor($c);
            $memberIds = (clone $q)->pluck('m.id');
            DB::table('notifications')->insertUsing(['member_id', 'kind', 'title', 'body', 'url', 'campaign_id', 'created_at'],
                (clone $q)->selectRaw('m.id, ?, ?, ?, ?, ?, NOW()', [$c->kind, $c->title, $c->body, $c->url, $c->id]));
            // Live pop-up for members who are online (big audiences pick it up on their next page load)
            if ($memberIds->count() <= 2000) {
                $plain = mb_substr(trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags((string) $c->body)))), 0, 160);
                foreach ($memberIds as $mid) {
                    Realtime::publish('notify', ['kind' => $c->kind, 'title' => $c->title, 'toast' => $c->title, 'text' => $plain, 'url' => $c->url, 'campaign' => (int) $c->id], 'member', $mid);
                }
            }
            DB::table('notification_campaigns')->where('id', $c->id)->update(['status' => 'sent', 'sent_at' => now(), 'recipients' => $memberIds->count()]);
            Realtime::staff('notifications', ['action' => 'sent', 'id' => (int) $c->id, 'toast' => "Notification \"{$c->title}\" sent to {$memberIds->count()} member" . ($memberIds->count() === 1 ? '' : 's')]);
            return $memberIds->count();
        } catch (\Throwable $e) {
            DB::table('notification_campaigns')->where('id', $c->id)->update(['status' => 'scheduled']);
            throw $e;
        }
    }

    /** Send scheduled campaigns that are due. Runs every minute (scheduler) and, as a fallback, on page loads. */
    public static function dispatchDue(): int
    {
        $n = 0;
        foreach (DB::table('notification_campaigns')->where('status', 'scheduled')->where('send_at', '<=', now())->orderBy('send_at')->limit(20)->pluck('id') as $id) {
            try { $n += self::deliver((int) $id); } catch (\Throwable $e) { report($e); }
        }
        return $n;
    }

    /** At most once a minute per server: makes scheduling work even without the Windows task scheduler. */
    public static function dispatchSoon(): void
    {
        if (Cache::add('lh_notify_dispatch', 1, 60)) {
            try { self::dispatchDue(); } catch (\Throwable $e) { report($e); }
        }
    }
}
