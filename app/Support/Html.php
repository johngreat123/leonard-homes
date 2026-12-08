<?php

namespace App\Support;

use Symfony\Component\HtmlSanitizer\HtmlSanitizer;
use Symfony\Component\HtmlSanitizer\HtmlSanitizerConfig;

/**
 * Server-side HTML sanitiser for rich text (legal pages and page-builder blocks).
 * Only safe tags/attributes survive; scripts, event handlers, styles and javascript: links are removed.
 */
class Html
{
    /** YouTube video ID from a link (watch, youtu.be, shorts, embed, live) or a bare ID; '' if not valid. */
    public static function youtube(?string $url): string
    {
        $url = trim((string) $url);
        if (preg_match('~^[A-Za-z0-9_-]{11}$~', $url)) return $url;
        if (preg_match('~^(?:https?://)?(?:www\.|m\.)?(?:youtube\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})~', $url, $m)) return $m[1];
        return '';
    }

    private static ?HtmlSanitizer $s = null;

    public static function clean(?string $html, int $max = 200000): string
    {
        if ($html === null || $html === '') return '';
        if (!self::$s) {
            $config = (new HtmlSanitizerConfig())
                ->allowElement('p')->allowElement('br')->allowElement('hr')
                ->allowElement('strong')->allowElement('b')->allowElement('em')->allowElement('i')->allowElement('u')
                ->allowElement('h2')->allowElement('h3')->allowElement('h4')
                ->allowElement('ul')->allowElement('ol')->allowElement('li')->allowElement('blockquote')
                ->allowElement('table')->allowElement('thead')->allowElement('tbody')->allowElement('tr')->allowElement('th')->allowElement('td')
                ->allowElement('a', ['href', 'title', 'target'])
                ->allowElement('img', ['src', 'alt', 'width', 'height'])
                ->allowLinkSchemes(['https', 'http', 'mailto', 'tel'])
                ->allowRelativeLinks()
                ->allowMediaSchemes(['https'])
                ->allowRelativeMedias()
                ->forceAttribute('a', 'rel', 'noopener noreferrer')
                ->withMaxInputLength($max);
            self::$s = new HtmlSanitizer($config);
        }
        return self::$s->sanitize($html);
    }

    /** Plain text with no tags (for titles, labels, etc.). */
    public static function text($v, int $max = 500): string
    {
        return mb_substr(trim(strip_tags((string) $v)), 0, $max);
    }

    /** Internal path (/about, #contact, /p/x?y=1) or http(s) URL - anything else becomes ''. */
    public static function url($v): string
    {
        $v = trim((string) $v);
        if ($v === '') return '';
        if (preg_match('~^(/(?!/)|#|\?)[^\s<>"\'`]*$~', $v)) return mb_substr($v, 0, 500);
        if (filter_var($v, FILTER_VALIDATE_URL) && preg_match('~^https?://~i', $v)) return mb_substr($v, 0, 500);
        if (preg_match('~^(mailto:|tel:)[^\s<>"\']+$~i', $v)) return mb_substr($v, 0, 500);
        return '';
    }

    /** Image: uploaded file path or https URL. */
    public static function image($v): string
    {
        $v = trim((string) $v);
        if ($v === '') return '';
        if (preg_match('~^uploads/[a-z0-9/_-]+\.(webp|jpe?g|png)$~i', $v)) return $v;
        if (preg_match('~^https://[^\s<>"\']+$~i', $v) && filter_var($v, FILTER_VALIDATE_URL)) return mb_substr($v, 0, 500);
        return '';
    }
}
