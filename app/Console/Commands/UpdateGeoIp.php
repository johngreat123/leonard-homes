<?php

namespace App\Console\Commands;

use App\Support\Geo;
use GeoIp2\Database\Reader;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

/**
 * Install / refresh the visitor-location database (scheduled monthly).
 *   php artisan lh:geoip              download + install
 *   php artisan lh:geoip --backfill   also fill in locations for visits stored as "Unknown"
 *
 * Source: MaxMind GeoLite2-City when MAXMIND_LICENSE_KEY is set in .env (free account at maxmind.com),
 * otherwise DB-IP "IP to City Lite" (free, no account, CC BY 4.0: https://db-ip.com).
 * The new file is checked with a test lookup before it replaces the old one.
 */
class UpdateGeoIp extends Command
{
    protected $signature = 'lh:geoip {--backfill : Re-locate stored visits that are "Unknown"}';
    protected $description = 'Download/refresh the free visitor-location database (DB-IP Lite or MaxMind GeoLite2)';

    public function handle(): int
    {
        @set_time_limit(0);
        @ini_set('memory_limit', '512M');
        $dir = storage_path('app/geoip');
        if (!is_dir($dir)) mkdir($dir, 0755, true);
        $key = trim((string) env('MAXMIND_LICENSE_KEY', ''));

        try {
            $installed = $key ? $this->maxmind($key, $dir) : $this->dbip($dir);
        } catch (\Throwable $e) {
            $this->error('Update failed: ' . $e->getMessage() . (Geo::file() ? ' (the current database stays in use)' : ''));
            return self::FAILURE;
        }
        $this->info("Installed: $installed");
        if ($this->option('backfill')) $this->backfill();
        return self::SUCCESS;
    }

    /** DB-IP City Lite: monthly file, this month or last month. */
    private function dbip(string $dir): string
    {
        $gz = "$dir/dbip-download.mmdb.gz";
        foreach ([now(), now()->subMonthNoOverflow()] as $m) {
            $url = 'https://download.db-ip.com/free/dbip-city-lite-' . $m->format('Y-m') . '.mmdb.gz';
            $this->line("Downloading $url …");
            $res = Http::timeout(600)->withOptions(['sink' => $gz])->get($url);
            if ($res->successful() && filesize($gz) > 1_000_000) break;
            @unlink($gz);
        }
        if (!is_file($gz)) throw new \RuntimeException('Could not download the DB-IP database. Check the internet connection.');

        // gunzip to a temporary file
        $tmp = "$dir/dbip-new.mmdb";
        $in = gzopen($gz, 'rb'); $out = fopen($tmp, 'wb');
        if (!$in || !$out) throw new \RuntimeException('Could not unpack the database.');
        while (!gzeof($in)) fwrite($out, gzread($in, 1 << 20));
        gzclose($in); fclose($out); @unlink($gz);
        return $this->install($tmp, base_path(Geo::DBIP), 'DB-IP City Lite');
    }

    /** MaxMind GeoLite2-City (needs a free licence key). */
    private function maxmind(string $key, string $dir): string
    {
        $tgz = "$dir/geolite-download.tar.gz";
        $this->line('Downloading MaxMind GeoLite2-City …');
        $res = Http::timeout(600)->withOptions(['sink' => $tgz])
            ->get('https://download.maxmind.com/app/geoip_download', ['edition_id' => 'GeoLite2-City', 'license_key' => $key, 'suffix' => 'tar.gz']);
        if (!$res->successful() || filesize($tgz) < 1_000_000) { @unlink($tgz); throw new \RuntimeException('MaxMind download failed (check MAXMIND_LICENSE_KEY).'); }
        $tar = "$dir/geolite-download.tar";
        @unlink($tar);
        (new \PharData($tgz))->decompress();               // -> .tar
        $ex = "$dir/geolite-extract";
        (new \PharData($tar))->extractTo($ex, null, true);
        $mmdb = collect(new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($ex)))->first(fn ($f) => str_ends_with($f->getFilename(), '.mmdb'));
        if (!$mmdb) throw new \RuntimeException('The MaxMind archive did not contain a .mmdb file.');
        $tmp = "$dir/geolite-new.mmdb";
        copy($mmdb->getPathname(), $tmp);
        @unlink($tgz); @unlink($tar); \Illuminate\Support\Facades\File::deleteDirectory($ex);
        return $this->install($tmp, base_path(Geo::MAXMIND), 'MaxMind GeoLite2-City');
    }

    /** Check the new file really works, then swap it in. */
    private function install(string $tmp, string $target, string $name): string
    {
        try {
            $r = new Reader($tmp);
            $test = $r->city('8.8.8.8');
            $type = $r->metadata()->databaseType;
            $r->close();
            if (!str_contains($type, 'City') || !$test->country->isoCode) throw new \RuntimeException("unexpected database type $type");
        } catch (\Throwable $e) {
            @unlink($tmp);
            throw new \RuntimeException("$name failed the test lookup: " . $e->getMessage());
        }
        if (is_file($target)) @unlink($target);
        rename($tmp, $target);
        return "$name (" . round(filesize($target) / 1048576) . ' MB) at ' . str_replace(base_path() . DIRECTORY_SEPARATOR, '', $target);
    }

    /** Visits stored before the database existed: look up their (anonymised) IP now. */
    private function backfill(): void
    {
        $n = 0;
        DB::table('visitor_sessions')->where('country', 'Unknown')->whereNotNull('ip_anon')->orderBy('id')
            ->chunkById(500, function ($rows) use (&$n) {
                foreach ($rows as $s) {
                    $g = Geo::lookup($s->ip_full ?: $s->ip_anon);
                    if ($g['country'] === 'Unknown') continue;
                    DB::table('visitor_sessions')->where('id', $s->id)->update($g);
                    $n++;
                }
            });
        $this->info("Locations filled in for $n earlier visit(s). Visits from this computer (localhost) stay \"Unknown\".");
    }
}
