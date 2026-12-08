<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Admin > Analytics (roles: super_admin, manager, marketing). */
class AnalyticsController extends Controller
{
    public const TABLES = ['countries', 'cities', 'ghana_regions', 'pages', 'properties', 'funnel', 'clicks', 'sources', 'campaigns', 'devices', 'browsers', 'os', 'series'];

    private function range(Request $r): array
    {
        $tz = config('app.timezone');
        $now = CarbonImmutable::now($tz);
        $range = (string) $r->query('range', '30');
        if ($range === 'custom') {
            try {
                $from = CarbonImmutable::createFromFormat('!Y-m-d', (string) $r->query('from'), $tz);
                $to = CarbonImmutable::createFromFormat('!Y-m-d', (string) $r->query('to'), $tz)->addDay();
            } catch (\Throwable $e) { $this->fail('Choose valid custom dates.', 422); }
            if ($to <= $from || $from->diffInDays($to) > 800) $this->fail('Choose a valid custom date range (max ~2 years).', 422);
        } elseif ($range === 'today') {
            $from = $now->startOfDay(); $to = $from->addDay();
        } else {
            $days = in_array((int) $range, [7, 30, 90], true) ? (int) $range : 30;
            $to = $now->startOfDay()->addDay(); $from = $to->subDays($days);
        }
        $len = $from->diffInSeconds($to);
        return [$from, $to, $from->subSeconds($len), $from];
    }

    private function kpis($from, $to): array
    {
        $s = DB::table('visitor_sessions')->where('started_at', '>=', $from)->where('started_at', '<', $to)
            ->selectRaw('COUNT(DISTINCT visitor_id) v, COUNT(*) s, AVG(duration_sec) t, SUM(page_count <= 1) b')->first();
        $pv = DB::table('page_views')->where('created_at', '>=', $from)->where('created_at', '<', $to)->count();
        return ['visitors' => (int) $s->v, 'sessions' => (int) $s->s, 'pageviews' => $pv, 'avg_time' => (int) round((float) $s->t),
            'bounce' => $s->s ? round($s->b / $s->s * 100, 1) : 0];
    }

    private function dataset(string $key, $from, $to)
    {
        $sess = fn () => DB::table('visitor_sessions')->where('visitor_sessions.started_at', '>=', $from)->where('visitor_sessions.started_at', '<', $to);
        $pv = fn () => DB::table('page_views')->where('page_views.created_at', '>=', $from)->where('page_views.created_at', '<', $to);
        $ev = fn () => DB::table('events')->where('events.created_at', '>=', $from)->where('events.created_at', '<', $to);
        return match ($key) {
            'countries' => $sess()->selectRaw('country AS label, country_code AS code, COUNT(DISTINCT visitor_id) AS visitors, COUNT(*) AS sessions')
                ->groupBy('country', 'country_code')->orderByDesc('visitors')->limit(30)->get(),
            'cities' => $sess()->selectRaw('city, region, country, COUNT(DISTINCT visitor_id) AS visitors')
                ->groupBy('city', 'region', 'country')->orderByDesc('visitors')->limit(30)->get(),
            'ghana_regions' => $sess()->where('country_code', 'GH')->selectRaw('region AS label, COUNT(DISTINCT visitor_id) AS visitors')
                ->groupBy('region')->orderByDesc('visitors')->get(),
            'pages' => $pv()->selectRaw('page, COUNT(*) AS views, ROUND(AVG(NULLIF(duration_sec,0))) AS avg_time, ROUND(AVG(NULLIF(max_scroll,0))) AS avg_scroll')
                ->groupBy('page')->orderByDesc('views')->limit(30)->get(),
            'properties' => $pv()->whereNotNull('page_views.property_id')->leftJoin('properties as p', 'p.id', '=', 'page_views.property_id')
                ->selectRaw('page_views.property_id AS id, MAX(p.title) AS title, COUNT(*) AS views, COUNT(DISTINCT page_views.visitor_id) AS visitors')
                ->groupBy('page_views.property_id')->orderByDesc('views')->limit(30)->get(),
            'funnel' => $this->funnel($from, $to),
            'clicks' => $ev()->whereIn('name', ['click_whatsapp', 'click_phone', 'click_book_tour', 'click_enquire', 'click_property_card', 'click_share', 'click_copy_link'])
                ->selectRaw('name AS label, COUNT(*) AS clicks')->groupBy('name')->orderByDesc('clicks')->get(),
            'sources' => $sess()->selectRaw("COALESCE(NULLIF(utm_source,''), ref_domain, '(direct)') AS source, COUNT(*) AS sessions, COUNT(DISTINCT visitor_id) AS visitors")
                ->groupBy('source')->orderByDesc('sessions')->limit(30)->get(),
            'campaigns' => $sess()->whereNotNull('utm_campaign')->leftJoin('events as e', fn ($j) => $j->on('e.session_id', '=', 'visitor_sessions.id')->where('e.name', 'form_submit'))
                ->selectRaw('utm_source AS source, utm_medium AS medium, utm_campaign AS campaign, COUNT(DISTINCT visitor_sessions.id) AS sessions, COUNT(DISTINCT e.session_id) AS leads')
                ->groupBy('utm_source', 'utm_medium', 'utm_campaign')->orderByDesc('sessions')->limit(50)->get(),
            'devices' => $sess()->selectRaw('device AS label, COUNT(*) AS sessions')->groupBy('device')->orderByDesc('sessions')->get(),
            'browsers' => $sess()->selectRaw('browser AS label, COUNT(*) AS sessions')->groupBy('browser')->orderByDesc('sessions')->get(),
            'os' => $sess()->selectRaw('os AS label, COUNT(*) AS sessions')->groupBy('os')->orderByDesc('sessions')->get(),
            'series' => $this->series($from, $to),
        };
    }

    /** Per property: views -> enquiries -> tour bookings. */
    private function funnel($from, $to)
    {
        $views = DB::table('page_views')->where('created_at', '>=', $from)->where('created_at', '<', $to)->whereNotNull('property_id')
            ->selectRaw('property_id, COUNT(*) n')->groupBy('property_id')->pluck('n', 'property_id');
        $leads = DB::table('leads')->where('created_at', '>=', $from)->where('created_at', '<', $to)->whereNotNull('property_id')
            ->selectRaw('property_id, COUNT(*) n')->groupBy('property_id')->pluck('n', 'property_id');
        $tours = DB::table('tour_bookings')->where('created_at', '>=', $from)->where('created_at', '<', $to)->whereNotNull('property_id')
            ->selectRaw('property_id, COUNT(*) n')->groupBy('property_id')->pluck('n', 'property_id');
        $ids = collect($views->keys())->merge($leads->keys())->merge($tours->keys())->unique();
        $titles = DB::table('properties')->whereIn('id', $ids)->pluck('title', 'id');
        return $ids->map(fn ($id) => ['id' => (int) $id, 'title' => $titles[$id] ?? "#$id (deleted)", 'views' => (int) ($views[$id] ?? 0),
            'enquiries' => (int) ($leads[$id] ?? 0), 'tours' => (int) ($tours[$id] ?? 0),
            'conversion' => ($views[$id] ?? 0) ? round((($leads[$id] ?? 0) + ($tours[$id] ?? 0)) / $views[$id] * 100, 1) : null])
            ->sortByDesc('views')->values()->take(50);
    }

    private function series($from, $to)
    {
        $byHour = $from->diffInHours($to) <= 24;
        $fmt = $byHour ? '%H:00' : '%Y-%m-%d';
        $v = DB::table('visitor_sessions')->where('started_at', '>=', $from)->where('started_at', '<', $to)
            ->selectRaw("DATE_FORMAT(started_at, '$fmt') d, COUNT(DISTINCT visitor_id) n")->groupBy('d')->pluck('n', 'd');
        $p = DB::table('page_views')->where('created_at', '>=', $from)->where('created_at', '<', $to)
            ->selectRaw("DATE_FORMAT(created_at, '$fmt') d, COUNT(*) n")->groupBy('d')->pluck('n', 'd');
        $out = [];
        for ($t = $from; $t < $to; $t = $byHour ? $t->addHour() : $t->addDay()) {
            $k = $byHour ? $t->format('H:00') : $t->format('Y-m-d');
            $out[] = ['d' => $k, 'visitors' => (int) ($v[$k] ?? 0), 'pageviews' => (int) ($p[$k] ?? 0)];
        }
        return $out;
    }

    public function index(Request $r)
    {
        [$from, $to, $pFrom, $pTo] = $this->range($r);
        $out = ['range' => ['from' => $from->toDateString(), 'to' => $to->subDay()->toDateString()],
            'kpi' => $this->kpis($from, $to), 'prev' => $this->kpis($pFrom, $pTo), 'live' => $this->liveCount(),
            'geo_enabled' => (bool) \App\Support\Geo::file(), 'geo_source' => \App\Support\Geo::source()];
        foreach (self::TABLES as $t) $out[$t] = $this->dataset($t, $from, $to);
        $out['feed'] = $this->feed();
        return response()->json($out);
    }

    private function liveCount(): int
    {
        return (int) DB::table('visitor_sessions')->where('last_seen_at', '>=', now()->subMinutes(5))->distinct()->count('visitor_id');
    }

    /** Live visitors + latest page views/clicks (last 5 minutes). */
    public function live()
    {
        return response()->json(['live' => $this->liveCount(), 'feed' => $this->feed(),
            'pages' => DB::table('page_views')->where('created_at', '>=', now()->subMinutes(5))->selectRaw('page, COUNT(*) n')->groupBy('page')->orderByDesc('n')->limit(10)->get()]);
    }

    private function feed()
    {
        $pv = DB::table('page_views as v')->join('visitor_sessions as s', 's.id', '=', 'v.session_id')->where('v.created_at', '>=', now()->subMinutes(30))
            ->selectRaw("'page_view' AS name, v.page, v.created_at, s.city, s.country, s.device")->orderByDesc('v.id')->limit(25);
        $ev = DB::table('events as e')->join('visitor_sessions as s', 's.id', '=', 'e.session_id')->where('e.created_at', '>=', now()->subMinutes(30))
            ->whereIn('e.name', ['click_whatsapp', 'click_phone', 'click_book_tour', 'click_enquire', 'form_submit'])
            ->selectRaw('e.name, e.page, e.created_at, s.city, s.country, s.device')->orderByDesc('e.id')->limit(25);
        return collect($pv->get())->merge($ev->get())->sortByDesc('created_at')->values()->take(30);
    }

    public function export(Request $r)
    {
        $t = (string) $r->query('table');
        if (!in_array($t, self::TABLES, true)) $this->fail('Unknown table.', 422);
        [$from, $to] = $this->range($r);
        $rows = collect($this->dataset($t, $from, $to))->map(fn ($x) => (array) $x);
        $name = "leonards-analytics-$t-{$from->toDateString()}-to-{$to->subDay()->toDateString()}.csv";
        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // Excel-friendly UTF-8
            if ($rows->isNotEmpty()) fputcsv($out, array_keys($rows->first()));
            foreach ($rows as $row) {
                // Neutralise spreadsheet formulas (CSV injection)
                fputcsv($out, array_map(fn ($v) => is_string($v) && preg_match('/^[=+\-@\t\r]/', $v) ? "'" . $v : $v, $row));
            }
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=utf-8']);
    }
}
