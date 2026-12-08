<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\Activity;
use App\Support\Html;
use App\Support\Menus;
use App\Support\Perms;
use App\Support\PropertyData;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Custom pages (block page builder) and Legal pages. All rich text is sanitised here on the server. */
class PagesController extends Controller
{
    public const BLOCKS = ['hero', 'richtext', 'image_text', 'gallery', 'property_grid', 'services', 'team', 'stats', 'faq', 'cta', 'contact', 'owner_form', 'tour', 'video', 'map', 'spacer'];
    private const RESERVED = ['admin', 'account', 'api', 'p', 'properties', 'property', 'about', 'privacy', 'cookies', 'terms', 'preview', 'build', 'uploads', 'index', 'page'];

    private function authorizeType(string $type): void
    {
        if (!Perms::can($this->staff(), $type === 'legal' ? 'legal' : 'pages')) $this->fail('You do not have permission for this section.', 403);
    }

    private function find(int $id): object
    {
        $p = DB::table('pages')->where('id', $id)->first() ?? $this->fail('Page not found.', 404);
        $this->authorizeType($p->type);
        return $p;
    }

    public function index(Request $r)
    {
        $type = $r->query('type') === 'legal' ? 'legal' : 'custom';
        $this->authorizeType($type);
        return response()->json(['rows' => DB::table('pages as p')->leftJoin('users as u', 'u.id', '=', 'p.updated_by')->where('p.type', $type)
            ->orderBy('p.title')->get(['p.id', 'p.slug', 'p.title', 'p.type', 'p.status', 'p.show_in_menu', 'p.updated_at', 'p.version', 'u.name as updated_by_name'])]);
    }

    public function show(int $id)
    {
        $p = $this->find($id);
        $p->sections = json_decode((string) $p->sections, true) ?: [];
        $p->editor = $p->updated_by ? DB::table('users')->where('id', $p->updated_by)->value('name') : null;
        return response()->json($p);
    }

    public function save(Request $r)
    {
        $in = (array) $r->input('data', []);
        $id = (int) ($in['id'] ?? 0);
        $old = $id ? $this->find($id) : null;
        $type = $old->type ?? ($in['type'] === 'legal' ? 'legal' : 'custom');
        $this->authorizeType($type);
        if (!$old && $type === 'legal') $this->fail('Legal pages are fixed (privacy, cookies, terms).', 422);

        // Someone else saved since this editor loaded the page?
        if ($old && isset($in['version']) && (int) $in['version'] !== (int) $old->version && empty($in['force'])) {
            $who = DB::table('users')->where('id', $old->updated_by)->value('name') ?: 'Another staff member';
            return response()->json(['error' => "$who changed this page while you were editing. Reload to see their version, or save again to overwrite it.", 'conflict' => true], 409);
        }

        $title = Html::text($in['title'] ?? '', 200);
        if ($title === '') $this->fail('Please enter a page title.', 422);
        $data = [
            'title' => $title,
            'status' => ($in['status'] ?? 'draft') === 'published' ? 'published' : 'draft',
            'meta_title' => Html::text($in['meta_title'] ?? '', 200) ?: null,
            'meta_description' => Html::text($in['meta_description'] ?? '', 300) ?: null,
            'og_image' => Html::image($in['og_image'] ?? '') ?: null,
            'show_in_menu' => !empty($in['show_in_menu']) ? 1 : 0,
            'updated_by' => $this->staff()->id,
            'updated_at' => now(),
        ];
        if ($type === 'legal') {
            $data['body'] = Html::clean((string) ($in['body'] ?? ''));
            $data['status'] = 'published';
        } else {
            $slug = $this->slug($in['slug'] ?? $title, $id);
            $data['slug'] = $slug;
            $data['sections'] = json_encode($this->sections((array) ($in['sections'] ?? [])), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }

        if ($old) {
            $data['version'] = (int) $old->version + 1;
            DB::table('pages')->where('id', $id)->update($data);
            if (isset($data['slug']) && $data['slug'] !== $old->slug) {
                DB::table('menu_items')->where('type', 'page')->where('target_id', $old->slug)->update(['target_id' => $data['slug']]);
                Menus::changed();
            }
        } else {
            $data += ['type' => $type, 'created_at' => now(), 'version' => 1];
            $id = DB::table('pages')->insertGetId($data);
        }
        $page = DB::table('pages')->where('id', $id)->first();

        // "Add this page to a menu" (top level or as a submenu item)
        if (!empty($in['add_to_menu']['menu_id'])) {
            $menuId = (int) $in['add_to_menu']['menu_id'];
            $parent = (int) ($in['add_to_menu']['parent_id'] ?? 0) ?: null;
            if (!Perms::can($this->staff(), 'menus')) $this->fail('Page saved, but you do not have permission to change menus.', 403);
            if (!DB::table('menus')->where('id', $menuId)->exists()) $this->fail('Menu not found.', 422);
            if ($parent && !DB::table('menu_items')->where('id', $parent)->where('menu_id', $menuId)->whereNull('parent_id')->exists()) $this->fail('Choose a main menu item as the parent.', 422);
            DB::table('menu_items')->insert(['menu_id' => $menuId, 'parent_id' => $parent, 'label' => mb_substr($page->title, 0, 80), 'type' => 'page',
                'target_id' => $page->slug, 'sort_order' => (int) DB::table('menu_items')->where('menu_id', $menuId)->where('parent_id', $parent)->max('sort_order') + 1]);
            Menus::changed();
        }

        Activity::log((int) $this->staff()->id, $old ? 'update' : 'create', $type === 'legal' ? 'legal' : 'pages', $id);
        Realtime::staff($type === 'legal' ? 'legal' : 'pages', ['action' => $old ? 'updated' : 'created', 'id' => $id, 'version' => (int) $page->version]);
        Realtime::public('page_updated', ['slug' => $page->slug]);
        $page->sections = json_decode((string) $page->sections, true) ?: [];
        return response()->json(['ok' => true, 'page' => $page]);
    }

    /** Quick show/hide (publish/unpublish) from the pages list. Hidden pages return a 404 on the website. */
    public function setStatus(Request $r, int $id)
    {
        $p = $this->find($id);
        if ($p->type === 'legal') $this->fail('Legal pages must stay published.', 422);
        $status = $r->input('status') === 'published' ? 'published' : 'draft';
        DB::table('pages')->where('id', $id)->update(['status' => $status, 'updated_by' => $this->staff()->id, 'updated_at' => now(), 'version' => (int) $p->version + 1]);
        Activity::log((int) $this->staff()->id, $status === 'published' ? 'publish' : 'unpublish', 'pages', $id);
        Realtime::staff('pages', ['action' => 'updated', 'id' => $id, 'version' => (int) $p->version + 1]);
        Realtime::public('page_updated', ['slug' => $p->slug]);
        Menus::changed(); // menu links to hidden pages disappear
        return response()->json(['ok' => true, 'status' => $status]);
    }

    public function duplicate(int $id)
    {
        $p = $this->find($id);
        if ($p->type === 'legal') $this->fail('Legal pages cannot be duplicated.', 422);
        $copy = (array) $p;
        unset($copy['id']);
        $copy['title'] = mb_substr($p->title . ' (copy)', 0, 200);
        $copy['slug'] = $this->slug($p->slug . '-copy', 0);
        $copy['status'] = 'draft';
        $copy['version'] = 1;
        $copy['updated_by'] = $this->staff()->id;
        $copy['created_at'] = $copy['updated_at'] = now();
        $newId = DB::table('pages')->insertGetId($copy);
        Activity::log((int) $this->staff()->id, 'duplicate', 'pages', $newId);
        Realtime::staff('pages', ['action' => 'created', 'id' => $newId]);
        return response()->json(['ok' => true, 'id' => $newId]);
    }

    public function destroy(int $id)
    {
        $p = $this->find($id);
        if ($p->type === 'legal') $this->fail('Legal pages cannot be deleted.', 422);
        DB::table('pages')->where('id', $id)->delete();
        if (DB::table('menu_items')->where('type', 'page')->where('target_id', $p->slug)->delete()) Menus::changed();
        Activity::log((int) $this->staff()->id, 'delete', 'pages', $id);
        Realtime::staff('pages', ['action' => 'deleted', 'id' => $id]);
        Realtime::public('page_updated', ['slug' => $p->slug]);
        return response()->json(['ok' => true]);
    }

    /* ---------- Helpers ---------- */
    private function slug(string $s, int $ignoreId): string
    {
        $slug = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower(iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s) ?: $s)), '-');
        $slug = mb_substr($slug ?: 'page', 0, 100);
        if (in_array($slug, self::RESERVED, true)) $slug .= '-page';
        $base = $slug; $n = 2;
        while (DB::table('pages')->where('slug', $slug)->where('id', '!=', $ignoreId)->exists()) $slug = $base . '-' . $n++;
        return $slug;
    }

    /** Clean every block: whitelisted types, fields, styles; HTML sanitised. */
    public function sections(array $blocks): array
    {
        $out = [];
        foreach (array_slice($blocks, 0, 60) as $b) {
            if (!is_array($b) || !in_array($b['type'] ?? '', self::BLOCKS, true)) continue;
            $d = (array) ($b['data'] ?? []);
            $s = (array) ($b['style'] ?? []);
            $t = fn ($k, $n = 200) => Html::text($d[$k] ?? '', $n);
            $data = match ($b['type']) {
                'hero' => ['title' => $t('title'), 'subtitle' => $t('subtitle', 600), 'image' => Html::image($d['image'] ?? ''),
                    'images' => $this->images($d['images'] ?? [], 8), 'button_label' => $t('button_label', 60), 'button_url' => Html::url($d['button_url'] ?? '')],
                'richtext' => ['heading' => $t('heading'), 'html' => Html::clean((string) ($d['html'] ?? ''), 60000)],
                'image_text' => ['heading' => $t('heading'), 'html' => Html::clean((string) ($d['html'] ?? ''), 20000), 'image' => Html::image($d['image'] ?? ''),
                    'image_side' => ($d['image_side'] ?? '') === 'right' ? 'right' : 'left', 'button_label' => $t('button_label', 60), 'button_url' => Html::url($d['button_url'] ?? '')],
                'gallery' => ['heading' => $t('heading'), 'images' => $this->images($d['images'] ?? [], 24)],
                'property_grid' => ['heading' => $t('heading'), 'type' => in_array($d['type'] ?? '', PropertyData::TYPES, true) ? $d['type'] : '',
                    'location' => $t('location', 100), 'limit' => max(1, min(12, (int) ($d['limit'] ?? 6)))],
                'services', 'team' => ['heading' => $t('heading'), 'subtitle' => $t('subtitle', 300)],
                'stats' => ['heading' => $t('heading'), 'items' => array_map(fn ($i) => ['value' => (float) ($i['value'] ?? 0), 'suffix' => Html::text($i['suffix'] ?? '', 6), 'label' => Html::text($i['label'] ?? '', 80)],
                    array_slice(array_filter((array) ($d['items'] ?? []), 'is_array'), 0, 6))],
                'faq' => ['heading' => $t('heading'), 'items' => array_map(fn ($i) => ['q' => Html::text($i['q'] ?? '', 300), 'a' => Html::clean((string) ($i['a'] ?? ''), 5000)],
                    array_slice(array_filter((array) ($d['items'] ?? []), 'is_array'), 0, 30))],
                'cta' => ['title' => $t('title'), 'text' => $t('text', 400), 'button_label' => $t('button_label', 60), 'button_url' => Html::url($d['button_url'] ?? '')],
                'contact' => ['heading' => $t('heading'), 'interest' => $t('interest', 60)],
                'tour' => ['heading' => $t('heading'), 'text' => $t('text', 400)],
                'owner_form' => ['heading' => $t('heading'), 'eyebrow' => $t('eyebrow', 60), 'side_title' => $t('side_title'), 'side_text' => $t('side_text', 600),
                    'points' => array_values(array_filter(array_map(fn ($x) => Html::text($x, 120), array_slice((array) ($d['points'] ?? []), 0, 8)))),
                    'service' => in_array($d['service'] ?? '', \App\Http\Controllers\LeadController::OWNER_SERVICES, true) ? $d['service'] : 'Sell my property'],
                // YouTube (ID only) or an uploaded, compressed MP4 from the media library
                'video' => ['heading' => $t('heading'), 'youtube' => $this->youtube((string) ($d['youtube'] ?? '')),
                    'file' => \App\Support\VideoStore::valid($d['file'] ?? ''), 'poster' => Html::image($d['poster'] ?? '')],
                'map' => ['heading' => $t('heading'), 'query' => $t('query', 200)],
                'spacer' => ['size' => in_array($d['size'] ?? '', ['small', 'medium', 'large'], true) ? $d['size'] : 'medium', 'divider' => !empty($d['divider'])],
            };
            $out[] = [
                'id' => preg_match('/^[a-z0-9]{1,20}$/i', (string) ($b['id'] ?? '')) ? $b['id'] : 'b' . bin2hex(random_bytes(4)),
                'type' => $b['type'],
                'data' => $data,
                'style' => [
                    'background' => in_array($s['background'] ?? '', ['white', 'ice', 'dark', 'gradient', 'image'], true) ? $s['background'] : 'white',
                    'bg_image' => Html::image($s['bg_image'] ?? ''),
                    'align' => in_array($s['align'] ?? '', ['left', 'center', 'right'], true) ? $s['align'] : 'left',
                    'spacing' => in_array($s['spacing'] ?? '', ['small', 'medium', 'large'], true) ? $s['spacing'] : 'medium',
                    'animation' => in_array($s['animation'] ?? '', ['none', 'fade', 'slide', 'zoom'], true) ? $s['animation'] : 'fade',
                    'mobile' => ($s['mobile'] ?? true) !== false,
                    'desktop' => ($s['desktop'] ?? true) !== false,
                    'anchor' => mb_substr(preg_replace('/[^a-z0-9_-]/', '', strtolower((string) ($s['anchor'] ?? ''))), 0, 40),
                ],
            ];
        }
        return $out;
    }

    private function images($list, int $max): array
    {
        $out = [];
        foreach (array_slice((array) $list, 0, $max) as $i) {
            $src = Html::image(is_array($i) ? ($i['src'] ?? '') : $i);
            if ($src) $out[] = ['src' => $src, 'alt' => Html::text(is_array($i) ? ($i['alt'] ?? '') : '', 200)];
        }
        return $out;
    }

    /** YouTube only: keep just the 11-character video ID. */
    private function youtube(string $url): string
    {
        if (preg_match('~^[A-Za-z0-9_-]{11}$~', $url)) return $url;
        if (preg_match('~^https://(www\.|m\.)?(youtube\.com/(watch\?v=|embed/|shorts/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})~', $url, $m)) return $m[4];
        return '';
    }
}
