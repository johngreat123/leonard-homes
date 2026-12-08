<?php

namespace App\Support;

use GeoIp2\Database\Reader;

/**
 * Visitor location, looked up on OUR server from a local .mmdb database (visitor IPs are never sent anywhere):
 *  - MaxMind GeoLite2-City  (storage/app/geoip/GeoLite2-City.mmdb)  when you have a MaxMind licence key, or
 *  - DB-IP City Lite        (storage/app/geoip/dbip-city-lite.mmdb) free, no account, CC BY 4.0 (attribution shown in Analytics)
 * Installed and refreshed monthly by  php artisan lh:geoip . Missing database or failed lookup => "Unknown".
 */
class Geo
{
    public const MAXMIND = 'storage/app/geoip/GeoLite2-City.mmdb';
    public const DBIP = 'storage/app/geoip/dbip-city-lite.mmdb';
    private static $reader = false;

    /** The database in use (absolute path) or null. */
    public static function file(): ?string
    {
        foreach (array_filter([env('GEOIP_DB'), self::MAXMIND, self::DBIP]) as $f) {
            $abs = preg_match('~^([a-z]:)?[\\\\/]~i', $f) ? $f : base_path($f);
            if (is_file($abs) && filesize($abs) > 1_000_000) return $abs;
        }
        return null;
    }

    /** 'MaxMind GeoLite2' | 'DB-IP' | null, for the attribution line. */
    public static function source(): ?string
    {
        $f = self::file();
        return !$f ? null : (stripos(basename($f), 'dbip') !== false ? 'DB-IP' : 'MaxMind GeoLite2');
    }

    public static function lookup(string $ip): array
    {
        $unknown = ['country' => 'Unknown', 'country_code' => null, 'region' => 'Unknown', 'city' => 'Unknown'];
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return $unknown;
        try {
            if (self::$reader === false) {
                $file = self::file();
                self::$reader = $file ? new Reader($file) : null;
            }
            if (!self::$reader) return $unknown;
            $r = self::$reader->city($ip);
            return [
                'country'      => $r->country->name ?: 'Unknown',
                'country_code' => $r->country->isoCode,
                'region'       => $r->mostSpecificSubdivision->name ?: 'Unknown',
                'city'         => $r->city->name ?: 'Unknown',
            ];
        } catch (\Throwable $e) {
            return $unknown;
        }
    }

    /** 102.176.45.123 -> 102.176.45.0 ; IPv6 keeps the first 3 groups (/48). */
    public static function anonymise(string $ip): string
    {
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            return preg_replace('/\.\d+$/', '.0', $ip);
        }
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) {
            $bin = inet_pton($ip);
            return inet_ntop(substr($bin, 0, 6) . str_repeat("\0", 10));
        }
        return '';
    }
}
