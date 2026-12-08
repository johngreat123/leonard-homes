<?php

namespace App\Http\Controllers;

use App\Support\Promotions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Public popup promotions.
 *   GET  api/promotions?place=site|dashboard
 *   POST api/promotions/{id}/event   {type: view|click|close}   (counter beacon, rate-limited, CSRF-exempt)
 */
class PromotionController extends Controller
{
    public function index(Request $r)
    {
        $place = $r->query('place') === 'dashboard' ? 'dashboard' : 'site';
        return response()->json(['rows' => Promotions::live($place)])->header('Cache-Control', 'public, max-age=60');
    }

    public function event(Request $r, int $id)
    {
        $type = (string) $r->input('type');
        if (!in_array($type, ['view', 'click', 'close'], true)) return response()->json(['ok' => false], 422);
        $ok = response()->json(['ok' => true]);   // same answer whether counted or not, so abusers learn nothing
        // This beacon is CSRF-exempt, so only accept it from our own pages (blocks other sites making visitors' browsers count)
        $origin = (string) ($r->headers->get('Origin') ?: $r->headers->get('Referer'));
        if ($origin === '' || parse_url($origin, PHP_URL_HOST) !== $r->getHost()) return $ok;
        if (\App\Support\UserAgent::isBot((string) $r->userAgent())) return $ok;
        // One count per IP per promotion per action every 30 minutes (whatever the browser); 30 events per hour per IP;
        // a click or close only counts after this IP's view was counted
        $ip = sha1($r->ip() . '|' . config('app.key'));
        $key = "promo:$id:$type:$ip";
        if (RateLimiter::tooManyAttempts($key, 1) || RateLimiter::tooManyAttempts("promo-ip:$ip", 30)) return $ok;
        if ($type !== 'view' && !RateLimiter::attempts("promo:$id:view:$ip")) return $ok;
        if (!DB::table('promotions')->where('id', $id)->where('active', 1)->exists()) return $ok;
        RateLimiter::hit($key, 1800);
        RateLimiter::hit("promo-ip:$ip", 3600);
        $col = ['view' => 'views', 'click' => 'clicks', 'close' => 'closes'][$type];
        DB::table('promotions')->where('id', $id)->increment($col, 1, ['updated_at' => DB::raw('updated_at')]);
        DB::statement("INSERT INTO promotion_daily (promotion_id, day, $col) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE $col = $col + 1", [$id, now()->toDateString()]);
        return response()->json(['ok' => true]);
    }
}
