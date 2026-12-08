<?php

namespace App\Console\Commands;

use App\Support\VideoStore;
use Dotenv\Dotenv;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;

/**
 * Go-live security check: prints PASS / WARN / FAIL for each item of the README go-live checklist.
 *   php artisan lh:security-check              all checks
 *   php artisan lh:security-check --no-http    skip the requests to APP_URL
 *   php artisan lh:security-check --no-audit   skip "composer audit" (needs internet)
 * Exit code 1 when anything FAILs, so it can stop a deploy script.
 * Read-only: it changes nothing and never runs the files it finds.
 */
class SecurityCheck extends Command
{
    protected $signature = 'lh:security-check {--no-http : Skip the HTTP checks against APP_URL} {--no-audit : Skip composer audit}';
    protected $description = 'Check the server and .env against the go-live security checklist';

    /** .exe files allowed in the project (outside vendor/ and node_modules/). */
    private const EXE_ALLOWED = ['ffmpeg-9.1/bin/ffmpeg.exe'];
    /** Part of the ffmpeg download but not used by the site: harmless, can be deleted. */
    private const EXE_UNUSED = ['ffmpeg-9.1/bin/ffprobe.exe'];
    private const SKIP_DIRS = ['vendor', 'node_modules', '.git'];

    private array $counts = ['PASS' => 0, 'WARN' => 0, 'FAIL' => 0];
    private ?array $envFile = null;

    public function handle(): int
    {
        $this->line('');
        $this->line('<options=bold>Leonards Homes security check</> (' . base_path() . ')');
        $this->line('');

        $this->section('Environment');
        $this->checkEnvironment();

        $this->section('Database');
        $this->checkDatabase();

        $this->section('Bot check and proxy');
        $this->checkTurnstile();
        $this->option('no-http') ? $this->report('WARN', 'Proxy / TRUSTED_PROXY_IPS', 'skipped (--no-http)') : $this->checkProxy();

        $this->section('Jobs and backups');
        $this->checkScheduler();
        $this->checkBackups();
        $this->checkFfmpeg();

        $this->section('Files');
        if ($this->option('no-http')) {
            $this->report('WARN', '.env and logs not reachable over HTTP', 'skipped (--no-http)');
        } else {
            $this->checkNotReachable('/.env', ['APP_KEY=', 'DB_PASSWORD', 'DB_USERNAME']);
            $this->checkNotReachable('/storage/logs/laravel.log', ['local.ERROR', 'production.ERROR', '.INFO:', 'Stack trace', '#0 ']);
        }
        $this->checkUploadsHtaccess();
        $this->checkExeFiles();

        $this->section('Dependencies');
        $this->option('no-audit') ? $this->report('WARN', 'composer audit', 'skipped (--no-audit)') : $this->checkComposerAudit();

        $this->line('');
        $this->line(sprintf('<fg=green>%d PASS</>  <fg=yellow>%d WARN</>  <fg=red>%d FAIL</>', $this->counts['PASS'], $this->counts['WARN'], $this->counts['FAIL']));
        if ($this->counts['FAIL']) $this->line('Fix every FAIL before going live. See README section 1 (Go-live security checklist).');
        $this->line('');
        return $this->counts['FAIL'] ? self::FAILURE : self::SUCCESS;
    }

    /* ---------------- Checks ---------------- */

    private function checkEnvironment(): void
    {
        $env = (string) config('app.env');
        $this->report($env === 'production' ? 'PASS' : 'FAIL', 'APP_ENV=production', "APP_ENV is \"$env\"");

        $this->report(config('app.debug') ? 'FAIL' : 'PASS', 'APP_DEBUG=false', config('app.debug')
            ? 'debug is ON: error pages show code, settings and stack traces to visitors' : 'debug is off');

        $channel = (string) config('logging.default');
        $level = strtolower((string) (config("logging.channels.$channel.level") ?? $this->env('LOG_LEVEL') ?? 'debug'));
        $this->report($level === 'debug' ? 'WARN' : 'PASS', 'LOG_LEVEL not debug', "LOG_LEVEL is \"$level\"" . ($level === 'debug' ? ' (use warning on the live server)' : ''));

        $key = (string) config('app.key');
        $raw = str_starts_with($key, 'base64:') ? base64_decode(substr($key, 7), true) : $key;
        if ($key === '') $this->report('FAIL', 'APP_KEY set', 'APP_KEY is empty: run php artisan key:generate');
        elseif ($raw === false || strlen($raw) !== 32) $this->report('FAIL', 'APP_KEY set', 'APP_KEY is not a valid 32-byte key');
        else $this->report('PASS', 'APP_KEY set', 'valid key');

        $url = (string) config('app.url');
        $this->report(str_starts_with(strtolower($url), 'https://') ? 'PASS' : 'FAIL', 'APP_URL is https', "APP_URL is $url");
    }

    private function checkDatabase(): void
    {
        $conn = (string) config('database.default');
        $c = (array) config("database.connections.$conn");
        if (($c['driver'] ?? '') === 'sqlite') { $this->report('WARN', 'Database user / password', 'SQLite: no user to check'); return; }
        $user = (string) ($c['username'] ?? '');
        $pass = (string) ($c['password'] ?? '');
        $this->report(in_array(strtolower($user), ['root', ''], true) ? 'FAIL' : 'PASS', 'DB user is not root', $user === '' ? 'DB_USERNAME is empty' : "DB_USERNAME is \"$user\"");
        if ($pass === '') $this->report('FAIL', 'DB password not empty', 'DB_PASSWORD is empty');
        elseif (strlen($pass) < 12) $this->report('WARN', 'DB password not empty', 'set, but shorter than 12 characters');
        else $this->report('PASS', 'DB password not empty', 'set');
    }

    private function checkTurnstile(): void
    {
        $site = (string) config('services.turnstile.site_key', '');
        $secret = (string) config('services.turnstile.secret_key', '');
        if ($site !== '' && $secret !== '') $this->report('PASS', 'Turnstile keys set', 'the "I am human" check is on');
        elseif ($site !== '' || $secret !== '') $this->report('FAIL', 'Turnstile keys set', 'only one of TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY is set: the check stays off');
        else $this->report('WARN', 'Turnstile keys set', 'not set: forms rely on the honeypot and rate limits only');
    }

    /** Looks at APP_URL's response headers for a CDN / reverse proxy. */
    private function checkProxy(): void
    {
        $proxies = trim((string) ($this->env('TRUSTED_PROXY_IPS') ?? ''));
        try {
            $res = Http::timeout(10)->withoutRedirecting()->withHeaders(['User-Agent' => 'lh-security-check'])->get((string) config('app.url'));
        } catch (\Throwable $e) {
            $this->report('WARN', 'TRUSTED_PROXY_IPS (if behind a proxy)', 'could not reach APP_URL: ' . $this->short($e->getMessage()));
            return;
        }
        $seen = [];
        if ($res->header('CF-RAY') !== '' || stripos($res->header('Server'), 'cloudflare') !== false) $seen[] = 'Cloudflare';
        foreach (['Via', 'X-Cache', 'X-Served-By', 'X-Amz-Cf-Id', 'X-Sucuri-ID', 'X-Fastly-Request-ID', 'X-Varnish'] as $h) {
            if ($res->header($h) !== '') $seen[] = $h;
        }
        if (!$seen) {
            $this->report('PASS', 'TRUSTED_PROXY_IPS (if behind a proxy)', 'no proxy headers seen' . ($proxies !== '' ? ' (TRUSTED_PROXY_IPS is set anyway)' : ''));
            return;
        }
        $via = implode(', ', array_unique($seen));
        if ($proxies === '') {
            $this->report('FAIL', 'TRUSTED_PROXY_IPS (if behind a proxy)', "proxy seen ($via) but TRUSTED_PROXY_IPS is empty: rate limits would hit every visitor at once");
        } elseif (app()->configurationIsCached() && getenv('TRUSTED_PROXY_IPS') === false && !isset($_SERVER['TRUSTED_PROXY_IPS'])) {
            // bootstrap/app.php reads it with env(), which returns nothing once config is cached
            $this->report('WARN', 'TRUSTED_PROXY_IPS (if behind a proxy)', "proxy seen ($via). TRUSTED_PROXY_IPS is in .env but config is cached, so the app may not read it: set it as a real server environment variable");
        } else {
            $this->report('PASS', 'TRUSTED_PROXY_IPS (if behind a proxy)', "proxy seen ($via) and TRUSTED_PROXY_IPS is set");
        }
    }

    private function checkScheduler(): void
    {
        $f = storage_path('app/schedule-heartbeat');
        if (!is_file($f)) {
            $this->report('FAIL', 'Scheduler ran in the last 24 h', 'never seen: set up "php artisan schedule:run" every minute (README section 4)');
            return;
        }
        $age = time() - (int) (trim((string) @file_get_contents($f)) ?: filemtime($f));
        $this->report($age <= 86400 ? 'PASS' : 'FAIL', 'Scheduler ran in the last 24 h', 'last run ' . $this->ago($age));
    }

    private function checkBackups(): void
    {
        $dir = (string) config('app.backup_dir');
        $files = is_dir($dir) ? array_filter(glob(rtrim($dir, '/\\') . DIRECTORY_SEPARATOR . '*') ?: [], fn ($f) => is_file($f) && preg_match('~\.(sql|gz|zip|7z|bz2|xz)$~i', $f)) : [];
        if (!$files) {
            $this->report('FAIL', 'Database backup < 24 h old', "no backup files (.sql, .gz, .zip…) in $dir (set BACKUP_DIR if they are elsewhere)");
            return;
        }
        usort($files, fn ($a, $b) => filemtime($b) <=> filemtime($a));
        $age = time() - filemtime($files[0]);
        $this->report($age <= 86400 ? 'PASS' : 'FAIL', 'Database backup < 24 h old', 'newest: ' . basename($files[0]) . ', ' . $this->ago($age));
    }

    private function checkFfmpeg(): void
    {
        $f = VideoStore::ffmpeg();
        $this->report($f ? 'PASS' : 'WARN', 'ffmpeg found', $f ? $this->rel($f) : 'not found: photo videos are off and video uploads are limited to 25 MB (README section 2)');
    }

    /** The file must answer 403/404. A 200 that contains the file's content is a FAIL. */
    private function checkNotReachable(string $path, array $markers): void
    {
        $url = rtrim((string) config('app.url'), '/') . $path;
        $label = "$path not reachable over HTTP";
        try {
            $res = Http::timeout(10)->withHeaders(['User-Agent' => 'lh-security-check'])->get($url);
        } catch (\Throwable $e) {
            $this->report('WARN', $label, 'could not connect: ' . $this->short($e->getMessage()));
            return;
        }
        $code = $res->status();
        if (in_array($code, [403, 404], true)) { $this->report('PASS', $label, "$url answers $code"); return; }
        $body = substr((string) $res->body(), 0, 200000);
        foreach ($markers as $m) {
            if (stripos($body, $m) !== false) { $this->report('FAIL', $label, "$url answers $code and shows the file. Point the document root at public/ and block it"); return; }
        }
        $this->report('WARN', $label, "$url answers $code (expected 403 or 404). It doesn't look like the file, but check it in a browser");
    }

    private function checkUploadsHtaccess(): void
    {
        $f = public_path('uploads/.htaccess');
        if (!is_file($f)) { $this->report('FAIL', 'uploads/.htaccess present', 'missing: scripts could run from public/uploads/'); return; }
        $t = strtolower((string) file_get_contents($f));
        $ok = str_contains($t, 'php_flag engine off') || str_contains($t, 'require all denied') || str_contains($t, 'removehandler');
        $this->report($ok ? 'PASS' : 'WARN', 'uploads/.htaccess present', ($ok ? 'blocks scripts' : 'present, but it does not seem to block PHP') . ' (Apache/LiteSpeed only: on Nginx deny *.php under /uploads/ in the server config)');
    }

    private function checkExeFiles(): void
    {
        $base = base_path();
        $bad = []; $unused = [];
        // Skip the package folders at the top level (vendor/, node_modules/, .git/); everything else is scanned
        $it = new \RecursiveIteratorIterator(new \RecursiveCallbackFilterIterator(
            new \RecursiveDirectoryIterator($base, \FilesystemIterator::SKIP_DOTS),
            fn (\SplFileInfo $f) => !($f->isDir() && in_array($f->getFilename(), self::SKIP_DIRS, true) && dirname($f->getPathname()) === $base)
        ), \RecursiveIteratorIterator::LEAVES_ONLY, \RecursiveIteratorIterator::CATCH_GET_CHILD);
        foreach ($it as $f) {
            if (!$f->isFile() || strtolower($f->getExtension()) !== 'exe') continue;
            $rel = $this->rel($f->getPathname());
            if (in_array($rel, self::EXE_ALLOWED, true)) continue;
            if (in_array($rel, self::EXE_UNUSED, true)) { $unused[] = $rel; continue; }
            $bad[] = $rel;
        }
        if ($bad) {
            $this->report('FAIL', 'No unknown .exe files', count($bad) . ' found. Delete them (don\'t run them) and scan the PC:');
            foreach ($bad as $b) $this->line("         - $b");
        } else {
            $this->report('PASS', 'No unknown .exe files', 'only ' . implode(', ', self::EXE_ALLOWED) . ' (vendor/ and node_modules/ not scanned)');
        }
        foreach ($unused as $u) $this->report('WARN', 'No unknown .exe files', "$u is part of the ffmpeg download but not used by the site: it can be deleted");
    }

    private function checkComposerAudit(): void
    {
        $cmd = is_file(base_path('composer.phar')) ? '"' . PHP_BINARY . '" composer.phar' : 'composer';
        try {
            $r = Process::path(base_path())->timeout(180)->env(['COMPOSER_NO_INTERACTION' => '1'])->run("$cmd audit --locked --format=json --no-interaction");
        } catch (\Throwable $e) {
            $this->report('WARN', 'composer audit', 'could not run composer: ' . $this->short($e->getMessage()));
            return;
        }
        $out = $r->output();
        $json = json_decode(substr($out, (int) strpos($out, '{')), true);
        if (!is_array($json)) {
            $this->report('WARN', 'composer audit', 'could not run it (composer missing or no internet): ' . $this->short(trim($r->errorOutput() ?: $out)));
            return;
        }
        $adv = [];
        foreach ((array) ($json['advisories'] ?? []) as $pkg => $list) {
            foreach ((array) $list as $a) $adv[] = $pkg . ' ' . ($a['affectedVersions'] ?? '') . ': ' . ($a['title'] ?? $a['cve'] ?? 'advisory');
        }
        $abandoned = array_keys(array_filter((array) ($json['abandoned'] ?? []), fn ($v) => $v !== false));
        if ($adv) {
            $this->report('FAIL', 'composer audit', count($adv) . ' security advisor' . (count($adv) === 1 ? 'y' : 'ies') . '. Run composer update for these packages:');
            foreach (array_slice($adv, 0, 15) as $a) $this->line('         - ' . $this->short($a, 140));
        } else {
            $this->report('PASS', 'composer audit', 'no known security advisories');
        }
        if ($abandoned) $this->report('WARN', 'composer audit', 'abandoned packages: ' . implode(', ', $abandoned));
    }

    /* ---------------- Helpers ---------------- */

    private function section(string $t): void
    {
        $this->line("<options=bold>$t</>");
    }

    private function report(string $status, string $check, string $detail = ''): void
    {
        $this->counts[$status]++;
        $color = ['PASS' => 'green', 'WARN' => 'yellow', 'FAIL' => 'red'][$status];
        $this->line(sprintf('  <fg=%s;options=bold>%s</>  %s%s', $color, $status, $check, $detail !== '' ? "<fg=gray> · $detail</>" : ''));
    }

    /** A value from the real environment, or from the .env file when config is cached (env() is then empty). */
    private function env(string $key): ?string
    {
        $v = env($key);
        if ($v !== null) return (string) $v;
        if ($this->envFile === null) {
            try { $this->envFile = is_file(base_path('.env')) ? Dotenv::parse((string) file_get_contents(base_path('.env'))) : []; }
            catch (\Throwable $e) { $this->envFile = []; }
        }
        return isset($this->envFile[$key]) ? (string) $this->envFile[$key] : null;
    }

    private function rel(string $p): string
    {
        $p = str_replace('\\', '/', $p);
        $b = str_replace('\\', '/', base_path()) . '/';
        return str_starts_with(strtolower($p), strtolower($b)) ? substr($p, strlen($b)) : $p;
    }

    private function ago(int $s): string
    {
        return $s < 120 ? "$s seconds ago" : ($s < 7200 ? round($s / 60) . ' minutes ago' : ($s < 172800 ? round($s / 3600) . ' hours ago' : round($s / 86400) . ' days ago'));
    }

    private function short(string $s, int $n = 160): string
    {
        $s = preg_replace('/\s+/', ' ', $s);
        return mb_strlen($s) > $n ? mb_substr($s, 0, $n - 1) . '…' : $s;
    }
}
