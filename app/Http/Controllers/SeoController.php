<?php

namespace App\Http\Controllers;

use App\Support\PropertyData;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Search engines:
 *   /robots.txt   what crawlers may visit (private areas blocked) + where the sitemap is
 *   /sitemap.xml  every public page, property and listing filter, with last-modified dates
 */
class SeoController extends Controller
{
    public function robots()
    {
        $txt = implode("\n", [
            'User-agent: *',
            'Allow: /',
            'Disallow: /admin',
            'Disallow: /account',
            'Disallow: /api/',
            'Disallow: /preview',
            'Disallow: /tour/payment',
            '',
            'Sitemap: ' . url('/sitemap.xml'),
            '',
        ]);
        return response($txt, 200, ['Content-Type' => 'text/plain; charset=UTF-8', 'Cache-Control' => 'public, max-age=3600']);
    }

    public function sitemap()
    {
        $xml = Cache::remember('lh_sitemap', 900, function () {
            $urls = [];
            $add = function (string $path, $lastmod = null, string $freq = 'weekly', string $prio = '0.6') use (&$urls) {
                $urls[] = ['loc' => url($path), 'lastmod' => $lastmod ? date('Y-m-d', strtotime((string) $lastmod)) : null, 'freq' => $freq, 'prio' => $prio];
            };
            $newest = DB::table('properties')->where('review_status', 'approved')->max('updated_at');
            $add('/', $newest, 'daily', '1.0');
            $add('/properties', $newest, 'daily', '0.9');
            foreach (PropertyData::TYPES as $t) {
                if (PropertyData::publicQuery()->where('p.type', $t)->exists()) $add('/properties?type=' . $t, $newest, 'daily', '0.8');
            }
            $add('/about', null, 'monthly', '0.6');
            foreach (PropertyData::publicQuery()->orderByDesc('p.id')->limit(5000)->get(['p.id', 'p.updated_at', 'p.created_at']) as $p) {
                $add('/property/' . $p->id, $p->updated_at ?: $p->created_at, 'weekly', '0.8');
            }
            foreach (DB::table('pages')->where('status', 'published')->get(['slug', 'type', 'updated_at', 'created_at']) as $pg) {
                $legal = $pg->type === 'legal';
                $add($legal ? '/' . $pg->slug : '/p/' . $pg->slug, $pg->updated_at ?: $pg->created_at, $legal ? 'yearly' : 'monthly', $legal ? '0.2' : '0.7');
            }
            $out = '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
            foreach ($urls as $u) {
                $out .= '  <url><loc>' . htmlspecialchars($u['loc'], ENT_XML1) . '</loc>'
                    . ($u['lastmod'] ? '<lastmod>' . $u['lastmod'] . '</lastmod>' : '')
                    . '<changefreq>' . $u['freq'] . '</changefreq><priority>' . $u['prio'] . "</priority></url>\n";
            }
            return $out . '</urlset>' . "\n";
        });
        return response($xml, 200, ['Content-Type' => 'application/xml; charset=UTF-8', 'Cache-Control' => 'public, max-age=900']);
    }
}
