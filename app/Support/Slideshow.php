<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Turns a listing's photos into a short MP4 "photo video" with ffmpeg:
 *  1280x720, 3.5 s per photo with smooth cross-fade / slide transitions, H.264, no sound, "faststart".
 * Saved as properties.video (poster = the cover photo). properties.slideshow_hash remembers which
 * photos were used, so the video is only re-made when photos are added, removed or re-ordered.
 *
 * Made: when staff approve a listing, with the "Make video from photos" button, and by the
 * scheduled command  php artisan lh:slideshows  (every 5 minutes) for listings whose photos changed.
 */
class Slideshow
{
    private const W = 1280, H = 720, SHOW = 3.5, FADE = 0.7, MAX = 12;
    private const TRANSITIONS = ['fade', 'slideleft', 'smoothleft', 'fade', 'circleopen', 'slideright'];

    /** Photos (in gallery order) that will go into the video. */
    public static function photos(int $pid): array
    {
        $paths = DB::table('property_images')->where('property_id', $pid)->orderBy('sort_order')->orderBy('id')->limit(self::MAX)->pluck('path')->all();
        if (!$paths) {
            $cover = DB::table('properties')->where('id', $pid)->value('image');
            if ($cover) $paths = [$cover];
        }
        return $paths;
    }

    public static function hash(int $pid): string
    {
        return sha1(implode('|', self::photos($pid)));
    }

    /** Does this listing need a (new) photo video? */
    public static function stale(object $p): bool
    {
        return count(self::photos((int) $p->id)) >= 2 && $p->slideshow_hash !== self::hash((int) $p->id);
    }

    /**
     * Build the video. Returns ['path' => ..., 'seconds' => ..., 'photos' => n].
     * @throws RuntimeException with a friendly message
     */
    public static function make(int $pid): array
    {
        $ffmpeg = VideoStore::ffmpeg();
        if (!$ffmpeg) throw new RuntimeException('ffmpeg is not installed yet: put ffmpeg.exe in ffmpeg-9.1\\bin\\ (see README). Until then the website shows the photos as an automatic slideshow.');
        $photos = self::photos($pid);
        if (count($photos) < 2) throw new RuntimeException('Add at least 2 photos to make a video.');

        $inputs = [];
        foreach ($photos as $p) {
            if (preg_match('~^https://~', $p)) { $inputs[] = $p; continue; }
            $local = public_path(ltrim($p, '/'));
            if (is_file($local)) $inputs[] = $local;
        }
        if (count($inputs) < 2) throw new RuntimeException('The photos could not be read.');

        // ffmpeg -loop 1 -t 4.2 -i photo1 ... -filter_complex "scale/crop each, then xfade chain" out.mp4
        $args = [$ffmpeg, '-hide_banner', '-loglevel', 'error', '-y'];
        $clip = self::SHOW + self::FADE;
        foreach ($inputs as $in) array_push($args, '-i', $in);   // one frame each: zoompan turns it into a $clip-second clip
        $f = [];
        foreach ($inputs as $i => $_) {
            // fill the frame (crop), slow gentle zoom for a "Ken Burns" feel
            $f[] = "[$i:v]scale=" . (self::W * 1.1) . ':' . (self::H * 1.1) . ':force_original_aspect_ratio=increase,crop=' . (self::W * 1.1) . ':' . (self::H * 1.1)
                . ",zoompan=z='min(zoom+0.0009,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=" . (int) round($clip * 25) . ':s=' . self::W . 'x' . self::H . ':fps=25'
                . ",setsar=1,format=yuv420p[v$i]";
        }
        $last = 'v0';
        for ($i = 1; $i < count($inputs); $i++) {
            $out = $i === count($inputs) - 1 ? 'out' : "x$i";
            $t = self::TRANSITIONS[($i - 1) % count(self::TRANSITIONS)];
            $f[] = "[$last][v$i]xfade=transition=$t:duration=" . self::FADE . ':offset=' . round($i * self::SHOW, 2) . "[$out]";
            $last = $out;
        }
        $sub = 'videos/' . date('Y/m');
        $dir = public_path('uploads/' . $sub);
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException('Upload folder is not writable.');
        $rel = "uploads/$sub/" . bin2hex(random_bytes(16)) . '.mp4';
        array_push($args, '-filter_complex', implode(';', $f), '-map', '[out]', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
            '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', '25', public_path($rel));

        @set_time_limit(300);
        $proc = proc_open($args, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);   // array form: no shell involved
        if (!is_resource($proc)) throw new RuntimeException('Could not start ffmpeg.');
        stream_get_contents($pipes[1]); $err = stream_get_contents($pipes[2]);
        fclose($pipes[1]); fclose($pipes[2]);
        $code = proc_close($proc);
        if ($code !== 0 || !is_file(public_path($rel)) || filesize(public_path($rel)) < 1000) {
            @unlink(public_path($rel));
            report(new RuntimeException("Slideshow ffmpeg failed for property $pid: " . mb_substr((string) $err, 0, 800)));
            throw new RuntimeException('The video could not be made from these photos. Please try again.');
        }

        // Replace the old photo video (only files in uploads/videos: never the photos themselves)
        $old = DB::table('properties')->where('id', $pid)->value('video');
        if ($old && str_starts_with($old, 'uploads/videos/')) VideoStore::delete($old);
        DB::table('properties')->where('id', $pid)->update(['video' => $rel, 'video_poster' => $photos[0], 'slideshow_hash' => self::hash($pid)]);
        Realtime::public('content_updated', ['entity' => 'properties', 'id' => $pid]);
        Realtime::staff('properties', ['action' => 'updated', 'id' => $pid]);
        return ['path' => $rel, 'seconds' => round(count($inputs) * self::SHOW + self::FADE, 1), 'photos' => count($inputs)];
    }

    /** Remove the photo video (e.g. fewer than 2 photos left). */
    public static function clear(int $pid): void
    {
        $old = DB::table('properties')->where('id', $pid)->value('video');
        if ($old && str_starts_with($old, 'uploads/videos/')) VideoStore::delete($old);
        DB::table('properties')->where('id', $pid)->update(['video' => null, 'video_poster' => null, 'slideshow_hash' => null]);
    }
}
