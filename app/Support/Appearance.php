<?php

namespace App\Support;

/**
 * Site customisation (Admin > Appearance), output as CSS variables from one small cached endpoint.
 * Brand defaults: sky #38bdf8 (main, light blue), royal #2b30a6 (logo accent), white.
 */
class Appearance
{
    public const DEFAULTS = [
        'primary'       => '#1592e6',   // Leonards bright blue: buttons, footer, highlights
        'secondary'     => '#2b30a6',   // royal: logo accent, small details
        'surface'       => '#ffffff',   // page background
        'ink'           => '#0c2d48',   // text on light backgrounds
        'font_pair'     => 'sora-inter',
        'button_style'  => 'pill',      // rounded | pill | square
        'header_style'  => 'glass',     // glass | solid
        'header_sticky' => true,
        'glass_blur'    => 18,          // px
        'animations'    => true,
        'whatsapp'      => 'right',     // off | left | right
    ];

    public const FONTS = [
        'sora-inter'        => ['Sora', 'Inter', 'family=Inter:wght@400;500;600;700&family=Sora:wght@600;700;800'],
        'poppins-inter'     => ['Poppins', 'Inter', 'family=Inter:wght@400;500;600;700&family=Poppins:wght@600;700;800'],
        'montserrat-opensans' => ['Montserrat', 'Open Sans', 'family=Montserrat:wght@600;700;800&family=Open+Sans:wght@400;500;600;700'],
        'playfair-lato'     => ['Playfair Display', 'Lato', 'family=Lato:wght@400;700&family=Playfair+Display:wght@600;700;800'],
        'dmserif-dmsans'    => ['DM Serif Display', 'DM Sans', 'family=DM+Sans:wght@400;500;600;700&family=DM+Serif+Display'],
    ];

    public static function get(): array
    {
        $saved = json_decode((string) Settings::get('appearance', ''), true);
        return array_merge(self::DEFAULTS, is_array($saved) ? $saved : []);
    }

    /** Validate and clean admin input. Returns [clean, errors]. */
    public static function clean(array $in): array
    {
        $out = self::get();
        $errors = [];
        foreach (['primary', 'secondary', 'surface', 'ink'] as $k) {
            if (!isset($in[$k])) continue;
            $v = strtolower(trim((string) $in[$k]));
            if (preg_match('/^#[0-9a-f]{6}$/', $v)) $out[$k] = $v; else $errors[] = "\"$k\" must be a colour like #38bdf8.";
        }
        if (isset($in['font_pair']) && isset(self::FONTS[$in['font_pair']])) $out['font_pair'] = $in['font_pair'];
        if (isset($in['button_style']) && in_array($in['button_style'], ['rounded', 'pill', 'square'], true)) $out['button_style'] = $in['button_style'];
        if (isset($in['header_style']) && in_array($in['header_style'], ['glass', 'solid'], true)) $out['header_style'] = $in['header_style'];
        if (isset($in['whatsapp']) && in_array($in['whatsapp'], ['off', 'left', 'right'], true)) $out['whatsapp'] = $in['whatsapp'];
        if (isset($in['header_sticky'])) $out['header_sticky'] = (bool) $in['header_sticky'];
        if (isset($in['animations'])) $out['animations'] = (bool) $in['animations'];
        if (isset($in['glass_blur'])) $out['glass_blur'] = max(0, min(40, (int) $in['glass_blur']));
        return [$out, $errors];
    }

    public static function luminance(string $hex): float
    {
        $c = array_map(fn ($x) => hexdec($x) / 255, str_split(ltrim($hex, '#'), 2));
        $c = array_map(fn ($v) => $v <= 0.03928 ? $v / 12.92 : (($v + 0.055) / 1.055) ** 2.4, $c);
        return 0.2126 * $c[0] + 0.7152 * $c[1] + 0.0722 * $c[2];
    }

    public static function contrast(string $a, string $b): float
    {
        [$l1, $l2] = [self::luminance($a), self::luminance($b)];
        return (max($l1, $l2) + 0.05) / (min($l1, $l2) + 0.05);
    }

    private static function mix(string $hex, string $with, float $amount): string
    {
        $a = array_map('hexdec', str_split(ltrim($hex, '#'), 2));
        $b = array_map('hexdec', str_split(ltrim($with, '#'), 2));
        return '#' . implode('', array_map(fn ($i) => str_pad(dechex((int) round($a[$i] + ($b[$i] - $a[$i]) * $amount)), 2, '0', STR_PAD_LEFT), [0, 1, 2]));
    }

    private static function rgb(string $hex): string
    {
        return implode(',', array_map('hexdec', str_split(ltrim($hex, '#'), 2)));
    }

    public static function fontsUrl(?array $a = null): string
    {
        $a ??= self::get();
        $f = self::FONTS[$a['font_pair']] ?? self::FONTS['sora-inter'];
        return 'https://fonts.googleapis.com/css2?' . $f[2] . '&display=swap';
    }

    public static function css(): string
    {
        $a = self::get();
        $f = self::FONTS[$a['font_pair']] ?? self::FONTS['sora-inter'];
        // Text on the primary colour: white (brand look) whenever it reaches 3:1, the WCAG minimum
        // for bold/large text such as button labels; otherwise dark ink.
        $onPrimary = self::contrast($a['primary'], '#ffffff') >= 3 ? '#ffffff' : $a['ink'];
        $radius = ['rounded' => '14px', 'pill' => '60px', 'square' => '4px'][$a['button_style']] ?? '60px';
        $vars = [
            '--sky'        => $a['primary'],
            '--sky-rgb'    => self::rgb($a['primary']),
            '--sky-300'    => self::mix($a['primary'], '#ffffff', .35),
            '--sky-100'    => self::mix($a['primary'], '#ffffff', .82),
            '--sky-50'     => self::mix($a['primary'], '#ffffff', .92),
            '--sky-700'    => self::mix($a['primary'], $a['ink'], .45),
            '--sky-600'    => self::mix($a['primary'], $a['ink'], .18),
            '--royal'      => $a['secondary'],
            '--royal-rgb'  => self::rgb($a['secondary']),
            '--surface'    => $a['surface'],
            '--ink'        => $a['ink'],
            '--ink-rgb'    => self::rgb($a['ink']),
            '--on-primary' => $onPrimary,
            '--btn-radius' => $radius,
            '--blur'       => (int) $a['glass_blur'] . 'px',
            '--font-head'  => '"' . $f[0] . '"',
            '--font-body'  => '"' . $f[1] . '"',
            '--header-bg'  => $a['header_style'] === 'solid' ? $a['surface'] : 'rgba(255,255,255,.72)',
            '--header-pos' => $a['header_sticky'] ? 'sticky' : 'relative',
        ];
        $css = ':root{' . implode(';', array_map(fn ($k, $v) => "$k:$v", array_keys($vars), $vars)) . '}';
        if (!$a['animations']) {
            $css .= '*,*::before,*::after{animation:none!important;transition:none!important}[data-reveal]{opacity:1!important;transform:none!important}';
        }
        if ($a['whatsapp'] === 'off') $css .= '.wa{display:none!important}';
        if ($a['whatsapp'] === 'left') $css .= '.wa{right:auto!important;left:22px}';
        return $css;
    }
}
