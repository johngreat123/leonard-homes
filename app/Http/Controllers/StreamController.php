<?php

namespace App\Http\Controllers;

use App\Support\Perms;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Server-Sent Events (Phase 7).
 *   GET api/admin/stream    staff only     - events for the sections their role can open (agents: own leads/tours)
 *   GET api/account/stream  members only   - events about their own listings, enquiries and tours
 *   GET api/stream/public   anyone         - non-personal events (property status, menu/page/appearance, live visitors)
 * Each connection lives ~55 s (works on shared hosting); EventSource reconnects and resumes from Last-Event-ID.
 * The same filters back the JSON polling fallback (…/events?last=ID) used when SSE is blocked.
 */
class StreamController extends Controller
{
    private const PUBLIC_CHANNELS = ['property_status', 'content_updated', 'menu_updated', 'page_updated', 'appearance_updated'];

    /* ---------- Who sees what ---------- */
    private function staffFilter($user): array
    {
        $sections = Perms::sectionsFor($user);
        $all = in_array('*', $sections, true);
        $agent = Perms::isAgent($user);
        $q = fn ($q) => $q->where(fn ($w) => $w->where('audience', 'staff')->orWhere(fn ($u) => $u->where('audience', 'user')->where('audience_id', (string) $user->id)));
        $check = function ($row) use ($all, $sections, $agent, $user) {
            if ($row->audience === 'user') return true;
            $channel = $row->channel === 'review' ? 'review' : $row->channel;
            if (!$all && !in_array($channel, $sections, true) && !in_array($channel, ['badges', 'access'], true)) return false;
            if ($agent && in_array($row->channel, ['leads', 'tours'], true)) {
                $p = json_decode($row->payload, true) ?: [];
                $to = $p['assigned_to'] ?? null;
                if ($row->channel === 'tours') return (int) $to === (int) $user->id;
                return $to === null || (int) $to === (int) $user->id;
            }
            return true;
        };
        return [$q, $check];
    }

    private function memberFilter($member): array
    {
        return [fn ($q) => $q->where('audience', 'member')->where('audience_id', (string) $member->id), fn () => true];
    }

    private function publicFilter(): array
    {
        return [fn ($q) => $q->where('audience', 'public')->whereIn('channel', self::PUBLIC_CHANNELS), fn () => true];
    }

    /* ---------- Endpoints ---------- */
    public function staffStream(Request $r)  { return $this->stream($r, ...$this->staffFilter($this->staff())); }
    public function memberStream(Request $r) { return $this->stream($r, ...$this->memberFilter($this->member())); }
    public function publicStream(Request $r) { return $this->stream($r, ...[...$this->publicFilter(), true, 'public']); }

    /**
     * Connection cap: each open stream keeps one PHP worker busy for ~55 s, so a script opening hundreds of
     * streams could take the site down. Every stream must claim a free "slot" (a cache key that expires on
     * its own after 70 s, so a crashed worker can never leak one):
     *   - at most SSE_PER_IP streams per IP address (default 10: an office sharing one connection; hidden tabs don't count)
     *   - at most SSE_PUBLIC_MAX streams for all website visitors together (default 40); staff and
     *     members are not counted there, so the admin always stays live.
     * A refused browser falls back to polling every 30 s automatically (see shared/realtime.js).
     */
    private function claimSlots(Request $r, ?string $pool): ?array
    {
        $claimed = [];
        $take = function (string $prefix, int $max) use (&$claimed) {
            for ($i = 0; $i < $max; $i++) {
                if (Cache::add("$prefix:$i", 1, 70)) { $claimed[] = "$prefix:$i"; return true; }
            }
            return false;
        };
        $ok = $take('sse:ip:' . sha1((string) $r->ip()), max(1, (int) env('SSE_PER_IP', 10)))
            && (!$pool || $take("sse:$pool", max(1, (int) env('SSE_PUBLIC_MAX', 40))));
        if ($ok) return $claimed;
        foreach ($claimed as $k) Cache::forget($k);
        return null;
    }

    public function staffPoll(Request $r)  { return $this->poll($r, ...$this->staffFilter($this->staff())); }
    public function memberPoll(Request $r) { return $this->poll($r, ...$this->memberFilter($this->member())); }
    public function publicPoll(Request $r) { return $this->poll($r, ...[...$this->publicFilter(), true]); }

    private function fetch(int $after, callable $scope, callable $check): array
    {
        $rows = DB::table('realtime_events')->where('id', '>', $after)->where($scope)->orderBy('id')->limit(200)->get();
        return [$rows->filter($check)->values(), (int) ($rows->last()->id ?? $after)];
    }

    private static function liveVisitors(): int
    {
        return (int) DB::table('visitor_sessions')->where('last_seen_at', '>=', now()->subMinutes(5))->distinct()->count('visitor_id');
    }

    /** JSON fallback: returns new events since ?last= */
    private function poll(Request $r, callable $scope, callable $check, bool $withVisitors = false)
    {
        $last = (int) $r->query('last', 0);
        if ($last <= 0) return response()->json(['last' => (int) DB::table('realtime_events')->max('id'), 'events' => []]);
        [$rows, $newLast] = $this->fetch($last, $scope, $check);
        $out = ['last' => $newLast, 'events' => $rows->map(fn ($e) => ['id' => (int) $e->id, 'channel' => $e->channel, 'data' => json_decode($e->payload, true)])];
        if ($withVisitors) $out['visitors'] = self::liveVisitors();
        return response()->json($out)->header('Cache-Control', 'no-store');
    }

    private function stream(Request $r, callable $scope, callable $check, bool $withVisitors = false, ?string $pool = null)
    {
        $slots = $this->claimSlots($r, $pool);
        if ($slots === null) {
            return response()->json(['error' => 'Live updates are busy; this page will refresh every 30 seconds instead.'], 503)
                ->header('Retry-After', '60')->header('Cache-Control', 'no-store');
        }

        $last = (int) ($r->header('Last-Event-ID') ?: $r->query('last', 0));
        if ($last <= 0) $last = (int) DB::table('realtime_events')->max('id');

        // Free the session before the long loop (Laravel's file sessions don't lock, but save now anyway)
        $r->session()->save();

        return response()->stream(function () use ($last, $scope, $check, $withVisitors, $slots) {
          // finally{} doesn't run if PHP stops on a closed connection; a shutdown function does
          register_shutdown_function(function () use ($slots) { foreach ($slots as $k) Cache::forget($k); });
          try {
            @ini_set('zlib.output_compression', '0');
            @ini_set('output_buffering', '0');
            @ini_set('implicit_flush', '1');
            while (ob_get_level() > 0) @ob_end_flush();
            @set_time_limit(75);
            ignore_user_abort(false);

            $send = function (string $s) { echo $s; @flush(); };
            // retry delay + the current position, so a reconnect resumes exactly from here
            $send("retry: 3000\nid: $last\nevent: hello\ndata: {}\n\n");
            $send(': ' . str_repeat(' ', 2048) . "\n\n"); // pushes the first bytes through any small buffers

            $start = time(); $beat = time(); $lastVisitors = 0;
            $visitorsAt = 0;
            while (time() - $start < 55) {
                if (connection_aborted()) break;
                [$rows, $last] = $this->fetch($last, $scope, $check);
                foreach ($rows as $e) {
                    $send("id: {$e->id}\nevent: {$e->channel}\ndata: {$e->payload}\n\n");
                }
                if ($withVisitors && time() - $visitorsAt >= 15) {
                    $n = self::liveVisitors();
                    if ($n !== $lastVisitors || !$visitorsAt) $send("event: visitors\ndata: " . json_encode(['count' => $n]) . "\n\n");
                    $lastVisitors = $n; $visitorsAt = time();
                }
                if (time() - $beat >= 15) { $send(": heartbeat\n\n"); $beat = time(); }
                usleep(1_500_000);
            }
          } finally {
            foreach ($slots as $k) Cache::forget($k);   // free the slots for the next connection
          }
        }, 200, [
            'Content-Type'      => 'text/event-stream; charset=utf-8',
            'Cache-Control'     => 'no-cache, no-store, no-transform',
            'X-Accel-Buffering' => 'no',
            'Connection'        => 'keep-alive',
        ]);
    }
}
