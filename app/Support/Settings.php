<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/** Key/value site settings, cached until changed. */
class Settings
{
    public static function all(): array
    {
        return Cache::rememberForever('lh_settings', fn () => DB::table('settings')->pluck('value', 'key_name')->all());
    }

    public static function get(string $key, $default = null)
    {
        $v = self::all()[$key] ?? null;
        return ($v === null || $v === '') ? $default : $v;
    }

    public static function set(array $values): void
    {
        foreach ($values as $k => $v) {
            DB::table('settings')->updateOrInsert(['key_name' => $k], ['value' => $v]);
        }
        Cache::forget('lh_settings');
    }

    public static function bump(string $key): int
    {
        $v = (int) self::get($key, 1) + 1;
        self::set([$key => (string) $v]);
        return $v;
    }

    /** Settings that are safe to send to the public website (no internal keys). */
    public static function publicSettings(): array
    {
        $keep = ['company_name', 'phone1', 'phone2', 'whatsapp', 'email', 'address', 'facebook', 'instagram', 'youtube', 'tiktok',
                 'hero_title', 'hero_subtitle', 'hero_image', 'about_title', 'about_intro', 'about_image1', 'about_image2', 'vision', 'mission',
                 'tour_blocked_days', 'tour_slots', 'tour_days_ahead', 'cookie_policy_version', 'footer_text', 'logo', 'favicon',
                 'appearance_version', 'menu_version', 'tour_fee_enabled', 'tour_fee_amount', 'tour_fee_note', 'tour_fee_pay_now', 'tour_fee_pay_arrival', 'pay_momo_number', 'pay_momo_name',
                 'owner_cta_enabled', 'owner_cta_title', 'owner_cta_text'];
        return array_intersect_key(self::all(), array_flip($keep));
    }
}
