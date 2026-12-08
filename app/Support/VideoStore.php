<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use RuntimeException;

/**
 * Video uploads (page builder video block, property videos).
 *  - checks the real type with finfo: MP4, WebM or MOV (iPhone)
 *  - if ffmpeg is installed (FFMPEG_PATH in .env, or on PATH) the video is COMPRESSED:
 *      H.264 MP4, max 1280px wide, CRF 28, AAC 96k, "faststart" so it starts playing immediately,
 *      plus a WebP poster image taken from the first second
 *  - without ffmpeg: MP4/WebM up to 25 MB are stored as they are and flagged "not compressed"
 * Random file names, stored in public/uploads/videos/YYYY/MM/ (PHP execution blocked there).
 */
class VideoStore
{
    public const MAX_BYTES = 200 * 1024 * 1024;      // upload limit when ffmpeg can compress
    public const MAX_RAW_BYTES = 25 * 1024 * 1024;   // limit when ffmpeg is missing
    private const TYPES = ['video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/quicktime' => 'mov', 'video/x-m4v' => 'mp4'];

    public static function ffmpeg(): ?string
    {
        $cfg = (string) env('FFMPEG_PATH', '');
        if ($cfg !== '' && !preg_match('~^([a-z]:)?[\\\\/]~i', $cfg)) $cfg = base_path($cfg);
        if ($cfg !== '' && is_file($cfg)) return $cfg;
        // A prebuilt ffmpeg placed inside the project (the ffmpeg-9.1 folder holds the source code;
        // put the Windows build's bin\ffmpeg.exe in ffmpeg-9.1\bin\ or ffmpeg\bin\)
        foreach (['ffmpeg-9.1/bin/ffmpeg.exe', 'ffmpeg-9.1/ffmpeg.exe', 'ffmpeg/bin/ffmpeg.exe', 'ffmpeg/ffmpeg.exe', 'ffmpeg-9.1/bin/ffmpeg', 'ffmpeg/bin/ffmpeg'] as $p) {
            if (is_file(base_path($p))) return base_path($p);
        }
        $finder = stripos(PHP_OS, 'WIN') === 0 ? 'where ffmpeg 2>NUL' : 'command -v ffmpeg 2>/dev/null';
        $found = trim((string) @shell_exec($finder));
        $found = $found ? strtok($found, "\r\n") : '';
        return $found && is_file($found) ? $found : null;
    }

    /** @return array{path:string,poster:?string,compressed:bool,bytes:int} */
    public static function store(UploadedFile $file): array
    {
        if (!$file->isValid()) throw new RuntimeException('Upload failed. The video may be larger than the server allows (see upload_max_filesize in php.ini).');
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($file->getRealPath());
        if (!isset(self::TYPES[$mime])) throw new RuntimeException('Only MP4, WebM or MOV videos are allowed.');

        $ffmpeg = self::ffmpeg();
        $size = $file->getSize();
        if ($size > self::MAX_BYTES) throw new RuntimeException('Videos must be 200 MB or smaller.');
        if (!$ffmpeg && $size > self::MAX_RAW_BYTES) {
            throw new RuntimeException('Video compression is not set up on this server (ffmpeg missing), so videos must be 25 MB or smaller. Install ffmpeg (see README) to upload larger videos.');
        }
        if (!$ffmpeg && $mime === 'video/quicktime') throw new RuntimeException('MOV videos need ffmpeg on the server to convert them. Please upload an MP4.');

        $sub = 'videos/' . date('Y/m');
        $dir = public_path('uploads/' . $sub);
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException('Upload folder is not writable.');
        $name = bin2hex(random_bytes(16));

        if (!$ffmpeg) {
            $ext = self::TYPES[$mime] === 'webm' ? 'webm' : 'mp4';
            $file->move($dir, "$name.$ext");
            return ['path' => "uploads/$sub/$name.$ext", 'poster' => null, 'compressed' => false, 'bytes' => (int) $size];
        }

        @set_time_limit(600);
        $in = escapeshellarg($file->getRealPath());
        $out = "$dir/$name.mp4";
        $cmd = escapeshellarg($ffmpeg) . " -y -hide_banner -loglevel error -i $in"
            . ' -vf "scale=\'min(1280,iw)\':-2" -c:v libx264 -preset veryfast -crf 28 -pix_fmt yuv420p'
            . ' -c:a aac -b:a 96k -ac 2 -movflags +faststart -map_metadata -1 ' . escapeshellarg($out) . ' 2>&1';
        exec($cmd, $log, $code);
        if ($code !== 0 || !is_file($out) || filesize($out) < 1000) {
            @unlink($out);
            throw new RuntimeException('The video could not be processed. Please try an MP4 file.');
        }

        // Poster frame -> WebP
        $poster = null;
        $tmp = "$dir/{$name}_poster.png";
        exec(escapeshellarg($ffmpeg) . ' -y -hide_banner -loglevel error -ss 1 -i ' . escapeshellarg($out) . ' -frames:v 1 ' . escapeshellarg($tmp) . ' 2>&1', $l2, $c2);
        if ($c2 === 0 && is_file($tmp)) {
            try { $poster = ImageStore::storePath($tmp, 'videos', 1280, 400, 16, 16)['path']; } catch (\Throwable $e) {}
            @unlink($tmp);
        }
        return ['path' => "uploads/$sub/$name.mp4", 'poster' => $poster, 'compressed' => true, 'bytes' => (int) filesize($out)];
    }

    public static function delete(?string $path): void
    {
        if ($path && preg_match('~^uploads/videos/[0-9/]+[a-f0-9]{32}\.(mp4|webm)$~', $path)) {
            $f = public_path($path);
            if (is_file($f)) @unlink($f);
        }
    }

    public static function valid(?string $path): string
    {
        $p = trim((string) $path);
        return preg_match('~^uploads/videos/[0-9/]+[a-f0-9]{32}\.(mp4|webm)$~', $p) ? $p : '';
    }
}
