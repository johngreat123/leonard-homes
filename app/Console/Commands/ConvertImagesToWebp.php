<?php

namespace App\Console\Commands;

use App\Support\ImageStore;
use App\Support\Menus;
use App\Support\Realtime;
use App\Support\Settings;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

/**
 * php artisan lh:webp            Download every external JPG/PNG image used by the site, convert it to
 *                                a local WebP (max 1600px, quality 75, + 400px thumbnail) and update the database.
 * php artisan lh:webp --dry-run  Only list what would be converted.
 * Already-converted images (uploads/...webp) are skipped, so it is safe to run again.
 */
class ConvertImagesToWebp extends Command
{
    protected $signature = 'lh:webp {--dry-run}';
    protected $description = 'Convert external JPG/PNG images to local WebP files and update the database';

    private array $done = [];

    public function handle(): int
    {
        $dry = (bool) $this->option('dry-run');
        $n = 0;

        // [table, id column, image column, thumb column|null, folder]
        $targets = [
            ['property_images', 'id', 'path', 'thumb', 'properties'],
            ['properties', 'id', 'image', null, 'properties'],
            ['slides', 'id', 'image', null, 'slides'],
            ['developments', 'id', 'image', null, 'media'],
            ['team', 'id', 'photo', null, 'team'],
            ['methods', 'id', 'image', null, 'media'],
        ];
        foreach ($targets as [$table, $idCol, $col, $thumbCol, $folder]) {
            foreach (DB::table($table)->where($col, 'like', 'http%')->get() as $row) {
                $this->line("$table #{$row->$idCol}: {$row->$col}");
                if ($dry) { $n++; continue; }
                $img = $this->convert($row->$col, $folder);
                if (!$img) continue;
                $update = [$col => $img['path']];
                if ($thumbCol) $update[$thumbCol] = $img['thumb'];
                DB::table($table)->where($idCol, $row->$idCol)->update($update);
                $n++;
            }
        }
        foreach (['hero_image', 'about_image1', 'about_image2'] as $key) {
            $v = Settings::get($key);
            if ($v && str_starts_with($v, 'http')) {
                $this->line("setting $key: $v");
                if ($dry) { $n++; continue; }
                if ($img = $this->convert($v, 'media')) { Settings::set([$key => $img['path']]); $n++; }
            }
        }
        if (!$dry && $n) {
            Cache::forget('lh_settings');
            Realtime::public('content_updated', ['entity' => 'images']);
        }
        $this->info(($dry ? 'Would convert ' : 'Converted ') . "$n image reference(s).");
        return self::SUCCESS;
    }

    private function convert(string $url, string $folder): ?array
    {
        if (isset($this->done[$url])) return $this->done[$url];
        try {
            $res = Http::timeout(30)->withHeaders(['User-Agent' => 'LeonardsHomes-ImageConverter/1.0'])->get($url);
            if (!$res->successful()) throw new \RuntimeException('HTTP ' . $res->status());
            $tmp = tempnam(sys_get_temp_dir(), 'lhimg');
            file_put_contents($tmp, $res->body());
            $img = ImageStore::storePath($tmp, $folder, 1600, 400, 16, 16);
            @unlink($tmp);
            DB::table('media')->insert(['kind' => 'image', 'path' => $img['path'], 'thumb' => $img['thumb'], 'folder' => $folder,
                'bytes' => (int) @filesize(public_path($img['path'])), 'width' => $img['width'], 'height' => $img['height']]);
            $this->info('   -> ' . $img['path']);
            return $this->done[$url] = $img;
        } catch (\Throwable $e) {
            $this->warn('   skipped: ' . $e->getMessage());
            return $this->done[$url] = null;
        }
    }
}
