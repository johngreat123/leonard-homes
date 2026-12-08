<?php

namespace App\Support;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/** Popup promotions: which ones are showing now, and their status. */
class Promotions
{
    public const PLACES = ['site', 'dashboard', 'both'];
    public const FREQ = ['once', 'daily', 'session', 'always'];

    public static function status(object $p): string
    {
        $now = now()->format('Y-m-d H:i:s');
        if (!$p->active) return 'off';
        if ($p->ends_at && $p->ends_at < $now) return 'expired';
        if ($p->starts_at && $p->starts_at > $now) return 'scheduled';
        return 'live';
    }

    public static function images($json): array
    {
        return array_values(array_filter((array) json_decode((string) $json, true), 'is_string'));
    }

    /** Live promotions for the website ("site") or the member dashboard ("dashboard"), cached for a minute. */
    public static function live(string $place): array
    {
        return Cache::remember("lh_promos_$place", 60, function () use ($place) {
            $now = now()->format('Y-m-d H:i:s');
            return DB::table('promotions')->where('active', 1)->whereIn('placement', [$place, 'both'])
                ->where(fn ($w) => $w->whereNull('starts_at')->orWhere('starts_at', '<=', $now))
                ->where(fn ($w) => $w->whereNull('ends_at')->orWhere('ends_at', '>=', $now))
                ->orderByDesc('priority')->orderByDesc('id')->limit(5)->get()
                ->map(fn ($p) => [
                    'id' => (int) $p->id, 'title' => $p->title, 'description' => $p->description,
                    'images' => array_map(fn ($i) => Controller::img($i), self::images($p->images)),
                    'button_label' => $p->button_label, 'button_url' => $p->button_url,
                    'frequency' => $p->frequency, 'delay' => (int) $p->delay_seconds,
                    // Changing a promotion shows it again to people who closed the old version
                    'version' => substr(sha1(implode('|', [$p->id, $p->title, $p->description, $p->images, $p->button_label, $p->button_url, $p->frequency, $p->starts_at])), 0, 10),
                ])->all();
        });
    }

    public static function forget(): void
    {
        foreach (['site', 'dashboard'] as $p) Cache::forget("lh_promos_$p");
    }
}
