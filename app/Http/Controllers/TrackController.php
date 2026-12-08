<?php

namespace App\Http\Controllers;

use App\Support\Geo;
use App\Support\Realtime;
use App\Support\Settings;
use App\Support\UserAgent;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Consent-based analytics (Phase 5). Receives batches from resources/js/site/track.js via navigator.sendBeacon.
 *  - only when the visitor accepted analytics (lh_consent cookie) and the hit came from our JS (js=1)
 *  - whitelisted event names, max 30 per batch, rate-limited per session, bots ignored
 *  - IP from REMOTE_ADDR (X-Forwarded-For only from proxies listed in TRUSTED_PROXY_IPS)
 *  - location looked up on our own server (GeoLite2); only an anonymised IP is stored unless
 *    "store full IP" is switched on in settings (then deleted after 30 days)
 */
class TrackController extends Controller
{
    public const EVENTS = ['page_view', 'page_leave', 'scroll', 'click_property_card', 'click_book_tour', 'click_enquire',
        'click_whatsapp', 'click_phone', 'click_share', 'click_copy_link', 'carousel', 'search', 'form_start', 'form_submit'];
    private const LIVE = ['page_view', 'click_book_tour', 'click_enquire', 'click_whatsapp', 'click_phone', 'form_submit'];

    public function store(Request $r)
    {
        $none = response()->noContent();
        $consent = json_decode((string) $r->cookie('lh_consent'), true);
        if (empty($consent['analytics'])) return $none;
        if (UserAgent::isBot($r->userAgent())) return $none;

        $in = json_decode($r->getContent() ?: '[]', true);
        if (!is_array($in) || ($in['js'] ?? 0) !== 1) return $none;
        $vid = (string) ($in['v'] ?? ''); $sid = (string) ($in['s'] ?? '');
        if (!preg_match('/^[a-f0-9]{32}$/', $vid) || !preg_match('/^[a-f0-9]{32}$/', $sid)) return $none;
        $events = array_slice(is_array($in['e'] ?? null) ? $in['e'] : [], 0, 30);
        if (!$events) return $none;

        $key = 'track:' . $sid;
        if (RateLimiter::tooManyAttempts($key, 300)) return response()->noContent(429);
        RateLimiter::hit($key, 600);

        $now = now();
        $session = DB::table('visitor_sessions')->where('session_key', $sid)->first();
        if (!$session) {
            $ip = (string) $r->ip();
            $geo = Geo::lookup($ip);
            $ua = UserAgent::parse($r->userAgent());
            $ref = mb_substr((string) ($in['ref'] ?? ''), 0, 500);
            $refHost = $ref ? (parse_url($ref, PHP_URL_HOST) ?: null) : null;
            if ($refHost && $refHost === $r->getHost()) { $ref = ''; $refHost = null; }
            $utm = is_array($in['utm'] ?? null) ? $in['utm'] : [];
            $u = fn ($k, $n = 100) => isset($utm[$k]) ? mb_substr(strip_tags((string) $utm[$k]), 0, $n) : null;
            $id = DB::table('visitor_sessions')->insertGetId([
                'session_key' => $sid, 'visitor_id' => $vid, 'started_at' => $now, 'last_seen_at' => $now,
                'ip_anon' => Geo::anonymise($ip) ?: null,
                'ip_full' => Settings::get('analytics_full_ip') === '1' ? $ip : null,
                'country' => $geo['country'], 'country_code' => $geo['country_code'], 'region' => $geo['region'], 'city' => $geo['city'],
                'device' => $ua['device'], 'browser' => $ua['browser'], 'os' => $ua['os'],
                'referrer' => $ref ?: null, 'ref_domain' => $refHost ? preg_replace('/^(www\.|m\.|l\.|lm\.)/', '', strtolower($refHost)) : null,
                'utm_source' => $u('source'), 'utm_medium' => $u('medium'), 'utm_campaign' => $u('campaign', 150),
                'utm_content' => $u('content', 150), 'utm_term' => $u('term', 150),
                'landing_page' => mb_substr((string) ($events[0]['p'] ?? '/'), 0, 255),
            ]);
            $session = (object) ['id' => $id, 'started_at' => $now, 'country' => $geo['country'], 'city' => $geo['city']];
        }

        $pages = 0; $live = [];
        foreach ($events as $e) {
            if (!is_array($e)) continue;
            $name = (string) ($e['n'] ?? '');
            if (!in_array($name, self::EVENTS, true)) continue;
            $page = mb_substr(preg_replace('/[\x00-\x1f]/', '', (string) ($e['p'] ?? '')), 0, 255) ?: null;
            $pid = isset($e['pid']) && ctype_digit((string) $e['pid']) ? (int) $e['pid'] : null;
            $vk = isset($e['vk']) && preg_match('/^[a-f0-9]{16}$/', (string) $e['vk']) ? $e['vk'] : null;

            if ($name === 'page_view') {
                DB::table('page_views')->insert(['session_id' => $session->id, 'visitor_id' => $vid, 'view_key' => $vk, 'page' => $page ?? '/',
                    'title' => mb_substr(strip_tags((string) ($e['t'] ?? '')), 0, 200) ?: null, 'property_id' => $pid, 'created_at' => $now]);
                $pages++;
            } elseif ($name === 'page_leave') {
                if ($vk) DB::table('page_views')->where('session_id', $session->id)->where('view_key', $vk)->update([
                    'duration_sec' => max(0, min(3600, (int) ($e['d'] ?? 0))), 'max_scroll' => max(0, min(100, (int) ($e['sc'] ?? 0)))]);
                continue;
            } else {
                $meta = is_array($e['m'] ?? null) ? array_slice($e['m'], 0, 8, true) : null;
                if ($meta) $meta = array_map(fn ($v) => is_scalar($v) ? mb_substr((string) $v, 0, 120) : null, $meta);
                DB::table('events')->insert(['session_id' => $session->id, 'visitor_id' => $vid, 'name' => $name, 'page' => $page,
                    'property_id' => $pid, 'meta' => $meta ? json_encode($meta, JSON_UNESCAPED_UNICODE) : null, 'created_at' => $now]);
            }
            if (in_array($name, self::LIVE, true)) $live[] = ['name' => $name, 'page' => $page, 'property_id' => $pid];
        }

        DB::table('visitor_sessions')->where('id', $session->id)->update([
            'last_seen_at' => $now, 'page_count' => DB::raw('page_count + ' . (int) $pages),
            'duration_sec' => max(0, $now->getTimestamp() - strtotime((string) $session->started_at)),
        ]);
        // Live feed for the Analytics screen (aggregated per batch, no personal data)
        if ($live) Realtime::staff('analytics', ['events' => array_slice($live, 0, 10), 'country' => $session->country ?? 'Unknown', 'city' => $session->city ?? 'Unknown']);
        return $none;
    }
}
