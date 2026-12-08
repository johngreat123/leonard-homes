<?php

namespace App\Console\Commands;

use App\Support\Slideshow;
use App\Support\VideoStore;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Turn listing photos into MP4 photo videos (ffmpeg) for every live listing whose photos changed.
 *   php artisan lh:slideshows            (scheduled every 5 minutes)
 *   php artisan lh:slideshows --id=8     (one listing, even if nothing changed)
 */
class MakeSlideshows extends Command
{
    protected $signature = 'lh:slideshows {--id= : Only this property} {--limit=10 : Max videos per run}';
    protected $description = 'Make photo videos (ffmpeg slideshows) for listings whose photos changed';

    public function handle(): int
    {
        if (!VideoStore::ffmpeg()) { $this->warn('ffmpeg not found (put ffmpeg.exe in ffmpeg-9.1\\bin\\). Skipped.'); return self::SUCCESS; }
        $q = DB::table('properties')->where('review_status', 'approved')->where('status', '!=', 'hidden');
        if ($this->option('id')) $q = DB::table('properties')->where('id', (int) $this->option('id'));
        $made = 0;
        foreach ($q->orderByDesc('id')->get() as $p) {
            $forced = (bool) $this->option('id');
            $photos = count(Slideshow::photos((int) $p->id));
            if ($photos < 2) { if ($p->video && $p->slideshow_hash) Slideshow::clear((int) $p->id); continue; }
            if (!$forced && !Slideshow::stale($p)) continue;
            try {
                $v = Slideshow::make((int) $p->id);
                $this->info("#$p->id {$p->title}: {$v['photos']} photos -> {$v['seconds']} s video ({$v['path']})");
                if (++$made >= (int) $this->option('limit')) break;
            } catch (\Throwable $e) {
                $this->error("#$p->id {$p->title}: " . $e->getMessage());
            }
        }
        if (!$made) $this->line('Nothing to do: all photo videos are up to date.');
        return self::SUCCESS;
    }
}
