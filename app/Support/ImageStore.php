<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use RuntimeException;

/**
 * Safe image uploads:
 *  - checks the REAL file type with finfo (jpg/png/webp only), max 8 MB
 *  - re-encodes with GD to WebP (max 1600px wide, quality 75) plus a 400px thumbnail
 *  - random file names, stored under public/uploads/<folder>/YYYY/MM/
 * Re-encoding strips anything hidden inside the original file.
 */
class ImageStore
{
    public const MAX_BYTES = 8 * 1024 * 1024;
    private const TYPES = ['image/jpeg' => 'jpeg', 'image/png' => 'png', 'image/webp' => 'webp'];

    /** @return array{path:string,thumb:string,width:int,height:int} */
    public static function store(UploadedFile $file, string $folder = 'properties', int $maxWidth = 1600, int $thumbWidth = 400): array
    {
        if (!$file->isValid()) throw new RuntimeException('Upload failed. Please try again.');
        return self::storePath($file->getRealPath(), $folder, $maxWidth, $thumbWidth);
    }

    /** Convert any local JPG/PNG/WebP file to WebP (+ thumbnail). Also used to convert old images. */
    public static function storePath(string $file, string $folder = 'properties', int $maxWidth = 1600, int $thumbWidth = 400, int $minW = 200, int $minH = 150): array
    {
        if (!function_exists('imagecreatefromjpeg') || !function_exists('imagewebp')) {
            report(new RuntimeException('PHP GD extension (with WebP) is not loaded: enable extension=gd in php.ini and restart Apache.'));
            throw new RuntimeException('Photo uploads are temporarily unavailable on the server (image processing is switched off). Please try again later.');
        }
        if (filesize($file) > self::MAX_BYTES) throw new RuntimeException('Each photo must be 8 MB or smaller.');

        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($file);
        if (!isset(self::TYPES[$mime])) throw new RuntimeException('Only JPG, PNG or WebP photos are allowed.');

        $info = @getimagesize($file);
        if (!$info || $info[0] < $minW || $info[1] < $minH) throw new RuntimeException('That image is too small or damaged.');
        if ($info[0] * $info[1] > 40_000_000) throw new RuntimeException('That image is too large (over 40 megapixels).');

        @ini_set('memory_limit', '512M');
        $src = match (self::TYPES[$mime]) {
            'jpeg' => @imagecreatefromjpeg($file),
            'png'  => @imagecreatefrompng($file),
            'webp' => @imagecreatefromwebp($file),
        };
        if (!$src) throw new RuntimeException('That image could not be read.');

        // Respect the camera's rotation (phone photos)
        if ($mime === 'image/jpeg' && function_exists('exif_read_data')) {
            $o = (int) (@exif_read_data($file)['Orientation'] ?? 1);
            $deg = [3 => 180, 6 => -90, 8 => 90][$o] ?? 0;
            if ($deg) { $r = imagerotate($src, $deg, 0); if ($r) { imagedestroy($src); $src = $r; } }
        }

        $sub = trim($folder, '/') . '/' . date('Y/m');
        $dir = public_path('uploads/' . $sub);
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException('Upload folder is not writable.');

        $name = bin2hex(random_bytes(16));
        [$w, $h] = self::save($src, "$dir/$name.webp", $maxWidth, 75);
        self::save($src, "$dir/{$name}_t.webp", $thumbWidth, 70);
        imagedestroy($src);

        return ['path' => "uploads/$sub/$name.webp", 'thumb' => "uploads/$sub/{$name}_t.webp", 'width' => $w, 'height' => $h];
    }

    private static function save(\GdImage $src, string $target, int $maxW, int $quality): array
    {
        $w = imagesx($src); $h = imagesy($src);
        if ($w > $maxW) { $nh = (int) round($h * $maxW / $w); $nw = $maxW; } else { $nw = $w; $nh = $h; }
        $dst = imagecreatetruecolor($nw, $nh);
        imagealphablending($dst, false); imagesavealpha($dst, true);
        imagecopyresampled($dst, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
        if (!imagewebp($dst, $target, $quality)) throw new RuntimeException('Could not save the image.');
        imagedestroy($dst);
        return [$nw, $nh];
    }

    /** Delete an uploaded file pair (only files inside public/uploads). */
    public static function delete(?string $path, ?string $thumb = null): void
    {
        foreach ([$path, $thumb] as $p) {
            if ($p && str_starts_with($p, 'uploads/') && !str_contains($p, '..')) {
                $full = public_path($p);
                if (is_file($full)) @unlink($full);
            }
        }
    }
}
