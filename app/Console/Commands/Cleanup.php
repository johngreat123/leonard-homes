<?php

namespace App\Console\Commands;

use App\Support\Realtime;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Daily data clean-up:   php artisan lh:cleanup
 *  - real-time events older than 24 hours
 *  - full visitor IPs older than 30 days (only stored if that setting is on)
 *  - raw analytics older than 13 months -> kept as monthly summaries, then deleted
 *  - consent records older than 24 months, used/expired password-reset tokens
 * Runs from the scheduler (cron / Task Scheduler) and, as a fallback, once a day on staff login.
 */
class Cleanup extends Command
{
    protected $signature = 'lh:cleanup';
    protected $description = 'Delete expired real-time events, full IPs (30 days), raw analytics (13 months) and old tokens';

    public function handle(): int
    {
        foreach (self::runAll() as $k => $n) $this->line(str_pad($k, 28) . $n);
        return self::SUCCESS;
    }

    public static function runAll(): array
    {
        $out = [];
        $out['realtime events'] = Realtime::cleanup();
        $out['full IPs cleared'] = DB::table('visitor_sessions')->whereNotNull('ip_full')->where('started_at', '<', now()->subDays(30))->update(['ip_full' => null]);

        $cut = now()->subMonths(13)->startOfMonth();
        $out['months summarised'] = self::summarise($cut);
        $out['raw events deleted'] = DB::table('events')->where('created_at', '<', $cut)->delete();
        $out['page views deleted'] = DB::table('page_views')->where('created_at', '<', $cut)->delete();
        $out['sessions deleted'] = DB::table('visitor_sessions')->where('started_at', '<', $cut)->delete();
        $out['consent records deleted'] = DB::table('consent_log')->where('created_at', '<', now()->subMonths(24))->delete();
        $out['reset tokens deleted'] = DB::table('member_password_resets')->where(fn ($q) => $q->whereNotNull('used_at')->orWhere('expires_at', '<', now()->subDay()))->delete();
        return $out;
    }

    /** Monthly totals (no personal data) for every month about to be deleted. */
    private static function summarise($cut): int
    {
        $months = DB::table('visitor_sessions')->where('started_at', '<', $cut)->selectRaw("DISTINCT DATE_FORMAT(started_at, '%Y-%m') m")->pluck('m');
        foreach ($months as $m) {
            $from = $m . '-01 00:00:00';
            $to = date('Y-m-01 00:00:00', strtotime($from . ' +1 month'));
            $put = function (string $metric, string $dim, int $value) use ($m) {
                DB::table('analytics_monthly')->updateOrInsert(['month' => $m, 'metric' => $metric, 'dim' => mb_substr($dim, 0, 190)], ['value' => $value]);
            };
            $s = DB::table('visitor_sessions')->whereBetween('started_at', [$from, $to])->selectRaw('COUNT(DISTINCT visitor_id) v, COUNT(*) s')->first();
            $put('visitors', '', (int) $s->v);
            $put('sessions', '', (int) $s->s);
            $put('pageviews', '', DB::table('page_views')->whereBetween('created_at', [$from, $to])->count());
            foreach (DB::table('visitor_sessions')->whereBetween('started_at', [$from, $to])->selectRaw('country, COUNT(*) n')->groupBy('country')->get() as $r) $put('country', (string) $r->country, (int) $r->n);
            foreach (DB::table('page_views')->whereBetween('created_at', [$from, $to])->selectRaw('page, COUNT(*) n')->groupBy('page')->orderByDesc('n')->limit(100)->get() as $r) $put('page', (string) $r->page, (int) $r->n);
            foreach (DB::table('events')->whereBetween('created_at', [$from, $to])->selectRaw('name, COUNT(*) n')->groupBy('name')->get() as $r) $put('event', (string) $r->name, (int) $r->n);
            foreach (DB::table('visitor_sessions')->whereBetween('started_at', [$from, $to])->selectRaw("COALESCE(NULLIF(utm_source,''), ref_domain, '(direct)') src, COUNT(*) n")->groupBy('src')->get() as $r) $put('source', (string) $r->src, (int) $r->n);
        }
        return $months->count();
    }
}
