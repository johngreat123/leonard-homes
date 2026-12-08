<?php

namespace App\Http\Controllers;

use App\Support\Appearance;
use App\Support\PropertyData;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Serves the HTML "shell" for every page: <head> with the page's SEO title/meta, Open Graph tags and
 * structured data (JSON-LD), filled from the database so search engines and WhatsApp/Facebook previews
 * work; then <div id="root"> holding a plain-HTML version of the page's main content (headings, text,
 * property links) for crawlers that don't run JavaScript. The React app replaces it when it starts.
 */
class ShellController extends Controller
{
    private const KNOWN = ['', 'about', 'properties', 'tour/payment'];
    private const TYPE_TITLE = ['sale' => 'Properties for Sale', 'rent' => 'Properties for Rent', 'airbnb' => 'Airbnb & Short Stays', 'land' => 'Land for Sale'];

    private function render(string $entry, array $meta = [], int $status = 200)
    {
        $s = Settings::all();
        $meta += [
            'title' => 'Leonards Homes | Real Estate, Construction & Property Management in Accra',
            'description' => 'Leonards Homes: property sales and rentals, land acquisition and registration, Airbnb and hostels, custom builds and full property management in East Legon, Accra.',
            'image' => self::img($s['hero_image'] ?? null),
            'type' => 'website',
            'noindex' => false,
            'preload' => null,
            'schema' => [],
            'fallback' => '',
        ];
        $meta['url'] ??= url()->current();
        $meta['description'] = Str::limit(trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags((string) $meta['description'])))), 300, '…');
        if ($entry === 'site' && !$meta['noindex']) array_unshift($meta['schema'], $this->organization($s));
        if ($meta['fallback'] !== '') $meta['fallback'] = '<div class="seo-fallback">' . $this->nav() . '<main>' . $meta['fallback'] . '</main></div>';
        return response()->view('shell', [
            'entry' => $entry,
            'meta' => $meta,
            'jsonld' => array_map(fn ($x) => json_encode($x, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP), $meta['schema']),
            'favicon' => self::img($s['favicon'] ?? ($s['logo'] ?? null)),
            'fonts' => Appearance::fontsUrl(),
            'appearanceCss' => url('api/appearance.css') . '?v=' . ($s['appearance_version'] ?? 1),
            'base' => rtrim(parse_url(url('/'), PHP_URL_PATH) ?? '', '/'),
        ], $status)->header('Cache-Control', 'no-cache, private');
    }

    /* ---------------- Structured data ---------------- */
    private function organization(array $s): array
    {
        $same = array_values(array_filter(array_map(fn ($k) => $s[$k] ?? null, ['facebook', 'instagram', 'youtube', 'tiktok'])));
        return array_filter([
            '@context' => 'https://schema.org', '@type' => 'RealEstateAgent', '@id' => url('/') . '#organization',
            'name' => $s['company_name'] ?? 'Leonards Homes', 'url' => url('/'),
            'logo' => self::img($s['logo'] ?? null), 'image' => self::img($s['hero_image'] ?? null),
            'description' => 'Real estate, construction and property management in East Legon, Accra.',
            'telephone' => $s['phone1'] ?? null, 'email' => $s['email'] ?? null,
            'address' => ($s['address'] ?? null) ? ['@type' => 'PostalAddress', 'streetAddress' => $s['address'], 'addressLocality' => 'Accra', 'addressRegion' => 'Greater Accra', 'addressCountry' => 'GH'] : null,
            'areaServed' => ['@type' => 'City', 'name' => 'Accra'],
            'sameAs' => $same ?: null,
        ]);
    }

    private function breadcrumbs(array $items): array
    {
        return ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => array_map(
            fn ($it, $i) => ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $it[0], 'item' => url($it[1])], $items, array_keys($items))];
    }

    /* ---------------- Plain-HTML content for crawlers ---------------- */
    private static function e($v): string { return e((string) $v); }

    private function price(object $p): string
    {
        if (!$p->price) return 'Price on request';
        return 'GH₵ ' . number_format((float) $p->price) . (in_array($p->type, ['rent'], true) ? ' per month' : ($p->type === 'airbnb' ? ' per night' : ''));
    }

    private function propertyList($rows, string $heading): string
    {
        if (!count($rows)) return '';
        $html = '<h2>' . self::e($heading) . '</h2><ul>';
        foreach ($rows as $p) {
            $bits = array_filter([$p->location, $p->beds ? "{$p->beds} bedrooms" : null, $this->price($p)]);
            $html .= '<li><a href="' . self::e(url('/property/' . $p->id)) . '">' . self::e($p->title) . '</a> · ' . self::e(implode(' · ', $bits)) . '</li>';
        }
        return $html . '</ul>';
    }

    private function nav(): string
    {
        $links = ['/' => 'Home', '/properties' => 'Properties', '/properties?type=sale' => 'For sale', '/properties?type=rent' => 'For rent',
            '/properties?type=airbnb' => 'Airbnb', '/p/list-your-property' => 'Sell or let your property', '/about' => 'About us'];
        return '<nav aria-label="Main"><ul>' . implode('', array_map(fn ($u, $l) => '<li><a href="' . self::e(url($u)) . '">' . self::e($l) . '</a></li>', array_keys($links), $links)) . '</ul></nav>';
    }

    /** Readable text from page-builder blocks (headings, rich text, FAQ). */
    private function blocksText(array $sections, bool $html = true): string
    {
        $out = '';
        foreach ($sections as $b) {
            $d = (array) ($b['data'] ?? []);
            switch ($b['type'] ?? '') {
                case 'hero': $out .= '<p>' . self::e($d['subtitle'] ?? '') . '</p>'; break;
                case 'richtext': case 'image_text':
                    if (!empty($d['heading'])) $out .= '<h2>' . self::e($d['heading']) . '</h2>';
                    $out .= '<p>' . self::e(Str::limit(trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags(str_replace('</', ' </', (string) ($d['html'] ?? '')))))), 1500)) . '</p>';
                    break;
                case 'faq':
                    if (!empty($d['heading'])) $out .= '<h2>' . self::e($d['heading']) . '</h2>';
                    foreach ((array) ($d['items'] ?? []) as $q) $out .= '<h3>' . self::e($q['q'] ?? '') . '</h3><p>' . self::e(strip_tags((string) ($q['a'] ?? ''))) . '</p>';
                    break;
                case 'cta': case 'owner_form': case 'contact': case 'tour':
                    $t = $d['title'] ?? $d['heading'] ?? '';
                    if ($t) $out .= '<h2>' . self::e($t) . '</h2>';
                    if (!empty($d['side_text'] ?? $d['text'] ?? '')) $out .= '<p>' . self::e($d['side_text'] ?? $d['text']) . '</p>';
                    break;
            }
        }
        return $out;
    }

    /* ---------------- Pages ---------------- */
    public function site(Request $r)
    {
        $path = trim($r->path(), '/');
        if (!in_array($path, self::KNOWN, true)) {
            return $this->render('site', ['title' => 'Page not found | Leonards Homes', 'noindex' => true], 404);
        }
        $s = Settings::all();
        $meta = [];
        switch ($path) {
            case '':
                $slide = DB::table('slides')->where('active', 1)->orderBy('sort_order')->orderBy('id')->value('image');
                if ($slide) $meta['preload'] = self::img($slide);
                $props = PropertyData::publicQuery()->orderByDesc('p.featured')->orderByDesc('p.id')->limit(12)->get();
                $meta['schema'][] = ['@context' => 'https://schema.org', '@type' => 'WebSite', 'name' => 'Leonards Homes', 'url' => url('/')];
                $meta['fallback'] = '<h1>' . self::e($s['hero_title'] ?? 'Leonards Homes: real estate, construction and property management in Accra') . '</h1>'
                    . '<p>' . self::e($s['hero_subtitle'] ?? '') . '</p>' . $this->propertyList($props, 'Featured properties');
                break;
            case 'about':
                $meta = ['title' => 'About Us | Leonards Homes, Building Dreams, One Brick at a Time',
                    'description' => 'Meet Leonards Homes: a community-focused real estate and construction firm in East Legon, Accra. Our vision, mission, values and team.',
                    'image' => self::img(Settings::get('about_image1'))];
                $meta['schema'][] = $this->breadcrumbs([['Home', '/'], ['About us', '/about']]);
                $meta['fallback'] = '<h1>' . self::e($s['about_title'] ?? 'About Leonards Homes') . '</h1><p>' . self::e($s['about_intro'] ?? '') . '</p>'
                    . (!empty($s['vision']) ? '<h2>Our vision</h2><p>' . self::e($s['vision']) . '</p>' : '')
                    . (!empty($s['mission']) ? '<h2>Our mission</h2><p>' . self::e($s['mission']) . '</p>' : '');
                break;
            case 'properties':
                $type = in_array($r->query('type'), PropertyData::TYPES, true) ? $r->query('type') : null;
                $h = $type ? self::TYPE_TITLE[$type] . ' in Accra' : 'Properties for Sale, Rent & Airbnb in Accra';
                $meta = ['title' => "$h | Leonards Homes",
                    'description' => $type ? "Browse " . strtolower(self::TYPE_TITLE[$type]) . " in Accra, verified by Leonards Homes. Photos, prices and tours."
                        : 'Browse houses, townhouses, apartments, land and short-stay Airbnb properties in Accra, verified by Leonards Homes.',
                    // Filtered lists get their own canonical URL; other filters (price, beds…) point back to it
                    'url' => url('/properties') . ($type ? '?type=' . $type : '')];
                $rows = PropertyData::publicQuery()->when($type, fn ($q) => $q->where('p.type', $type))->orderByDesc('p.id')->limit(100)->get();
                $meta['schema'][] = $this->breadcrumbs(array_filter([['Home', '/'], ['Properties', '/properties'], $type ? [self::TYPE_TITLE[$type], '/properties?type=' . $type] : null]));
                $meta['fallback'] = '<h1>' . self::e($h) . '</h1>' . $this->propertyList($rows, count($rows) . ' properties');
                break;
            case 'tour/payment':
                $meta = ['title' => 'Tour booking payment | Leonards Homes', 'noindex' => true];
                break;
        }
        return $this->render('site', $meta);
    }

    public function property(int $id)
    {
        $p = PropertyData::publicQuery()->where('p.id', $id)->first();
        if (!$p) return $this->render('site', ['title' => 'Property not available | Leonards Homes', 'noindex' => true], 404);
        $imgs = array_slice(PropertyData::images($id), 0, 8);
        $cover = $imgs[0]['src'] ?? self::img($p->image);
        $price = $this->price($p);
        $label = ['sale' => 'for sale', 'rent' => 'for rent', 'airbnb' => 'short stay', 'land' => 'land for sale'][$p->type] ?? '';
        $desc = trim(strip_tags((string) $p->description));
        $title = $p->meta_title ?: "{$p->title} $label in {$p->location} | Leonards Homes";

        $listing = array_filter([
            '@context' => 'https://schema.org', '@type' => 'RealEstateListing', 'name' => $p->title, 'url' => url('/property/' . $id),
            'description' => Str::limit($desc, 500) ?: null, 'image' => array_column($imgs, 'src') ?: ($cover ? [$cover] : null),
            'datePosted' => $p->created_at ? date('Y-m-d', strtotime($p->created_at)) : null,
            'offers' => array_filter(['@type' => 'Offer', 'priceCurrency' => 'GHS', 'price' => $p->price ? (float) $p->price : null,
                'availability' => $p->status === 'available' ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
                'businessFunction' => in_array($p->type, ['rent', 'airbnb'], true) ? 'http://purl.org/goodrelations/v1#LeaseOut' : 'http://purl.org/goodrelations/v1#Sell',
                'seller' => ['@id' => url('/') . '#organization']], fn ($v) => $v !== null),
            'contentLocation' => $p->location ? ['@type' => 'Place', 'name' => $p->location, 'address' => ['@type' => 'PostalAddress', 'addressLocality' => $p->location, 'addressCountry' => 'GH']] : null,
            'numberOfRooms' => is_numeric($p->beds) ? (float) $p->beds : null,
        ], fn ($v) => $v !== null && $v !== '');
        $typeName = self::TYPE_TITLE[$p->type] ?? 'Properties';

        $facts = array_filter([$p->location, $p->beds ? "{$p->beds} bedrooms" : null, $p->baths ? "{$p->baths} bathrooms" : null, $p->size, $p->furnishing, $price]);
        $fallback = '<h1>' . self::e($p->title) . '</h1><p><strong>' . self::e(implode(' · ', $facts)) . '</strong></p>'
            . ($cover ? '<img src="' . self::e($cover) . '" alt="' . self::e("{$p->title}, {$p->location}") . '" width="800" height="600">' : '')
            . ($desc ? '<p>' . self::e(Str::limit($desc, 2000)) . '</p>' : '')
            . '<p><a href="' . self::e(url('/properties?type=' . $p->type)) . '">More ' . self::e(strtolower($typeName)) . '</a></p>';

        return $this->render('site', [
            'title' => $title,
            'description' => $p->meta_description ?: Str::limit(trim("$price. " . ($p->beds ? "{$p->beds} bedrooms. " : '') . $desc), 200),
            'image' => $cover, 'type' => 'article', 'preload' => $cover,
            'schema' => [$listing, $this->breadcrumbs([['Home', '/'], ['Properties', '/properties'], [$typeName, '/properties?type=' . $p->type], [$p->title, '/property/' . $id]])],
            'fallback' => $fallback,
        ]);
    }

    public function page(string $slug)
    {
        $p = DB::table('pages')->where('slug', $slug)->where('status', 'published')->first();
        if (!$p) return $this->render('site', ['title' => 'Page not found | Leonards Homes', 'noindex' => true], 404);
        $sections = json_decode((string) $p->sections, true) ?: [];
        $img = $p->og_image ?: ($sections[0]['data']['image'] ?? null);
        // Description: SEO field, else the first hero subtitle / text block, else the legal page body
        $auto = '';
        foreach ($sections as $b) {
            $d = (array) ($b['data'] ?? []);
            $auto = trim(strip_tags((string) ($d['subtitle'] ?? $d['html'] ?? $d['text'] ?? '')));
            if ($auto !== '') break;
        }
        $schema = [$this->breadcrumbs([['Home', '/'], [$p->title, $p->type === 'legal' ? '/' . $slug : '/p/' . $slug]])];
        $faq = [];
        foreach ($sections as $b) if (($b['type'] ?? '') === 'faq') foreach ((array) ($b['data']['items'] ?? []) as $q) {
            if (!empty($q['q']) && !empty($q['a'])) $faq[] = ['@type' => 'Question', 'name' => $q['q'], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => strip_tags((string) $q['a'])]];
        }
        if ($faq) $schema[] = ['@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => $faq];
        $hero = collect($sections)->firstWhere('type', 'hero');
        return $this->render('site', [
            'title' => $p->meta_title ?: $p->title . ' | Leonards Homes',
            'description' => $p->meta_description ?: ($auto ?: Str::limit(strip_tags((string) $p->body), 200)),
            'image' => self::img($img) ?? null,
            'schema' => $schema,
            'fallback' => '<h1>' . self::e($hero['data']['title'] ?? $p->title) . '</h1>'
                . ($sections ? $this->blocksText($sections) : '<p>' . self::e(Str::limit(trim(strip_tags((string) $p->body)), 3000)) . '</p>'),
        ]);
    }

    public function legacyPage(Request $r)
    {
        $slug = (string) $r->query('slug');
        return redirect(preg_match('/^[a-z0-9-]{1,120}$/', $slug) ? url('/p/' . $slug) : url('/'), 301);
    }

    public function legacyProperty(Request $r)
    {
        $id = (int) $r->query('id');
        return redirect($id ? url('/property/' . $id) : url('/properties'), 301);
    }

    public function preview() { return $this->render('site', ['title' => 'Preview', 'noindex' => true]); }
    public function admin()   { return $this->render('admin', ['title' => 'Admin Dashboard | Leonards Homes', 'noindex' => true]); }
    public function account() { return $this->render('account', ['title' => 'My Account | Leonards Homes', 'noindex' => true]); }
}
