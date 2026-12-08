<?php

namespace App\Support;

/** Lightweight user-agent parsing: device type, browser, OS, and bot detection. */
class UserAgent
{
    private const BOTS = 'bot|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|embedly|quora link|'
        . 'pinterest|redditbot|applebot|yandex|baidu|duckduckbot|semrush|ahrefs|mj12|dotbot|petalbot|bytespider|gptbot|claudebot|ccbot|'
        . 'headless|phantomjs|puppeteer|playwright|selenium|lighthouse|pagespeed|gtmetrix|pingdom|uptime|curl|wget|python-requests|'
        . 'python-urllib|go-http-client|java/|okhttp|axios|node-fetch|httpclient|libwww|scrapy|preview';

    public static function isBot(?string $ua): bool
    {
        if (!$ua || strlen($ua) < 20) return true;
        return (bool) preg_match('~(' . self::BOTS . ')~i', $ua);
    }

    public static function parse(?string $ua): array
    {
        $ua = (string) $ua;
        $device = preg_match('~iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))~i', $ua) ? 'tablet'
            : (preg_match('~Mobi|iPhone|iPod|Android|BlackBerry|Opera Mini|IEMobile~i', $ua) ? 'mobile' : 'desktop');

        $browser = match (true) {
            (bool) preg_match('~Edg/~', $ua)              => 'Edge',
            (bool) preg_match('~OPR/|Opera~', $ua)        => 'Opera',
            (bool) preg_match('~SamsungBrowser~', $ua)    => 'Samsung Internet',
            (bool) preg_match('~UCBrowser~', $ua)         => 'UC Browser',
            (bool) preg_match('~Firefox|FxiOS~', $ua)     => 'Firefox',
            (bool) preg_match('~Chrome|CriOS~', $ua)      => 'Chrome',
            (bool) preg_match('~Safari~', $ua)            => 'Safari',
            default                                        => 'Other',
        };
        $os = match (true) {
            (bool) preg_match('~Windows~', $ua)                  => 'Windows',
            (bool) preg_match('~Android~', $ua)                  => 'Android',
            (bool) preg_match('~iPhone|iPad|iPod~', $ua)         => 'iOS',
            (bool) preg_match('~Mac OS X|Macintosh~', $ua)       => 'macOS',
            (bool) preg_match('~CrOS~', $ua)                     => 'ChromeOS',
            (bool) preg_match('~Linux~', $ua)                    => 'Linux',
            default                                               => 'Other',
        };
        return compact('device', 'browser', 'os');
    }
}
