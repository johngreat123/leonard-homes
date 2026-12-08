<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/** Menu builder data (Phase 6): resolves every item to a link the website can render. */
class Menus
{
    public const LOCATIONS = ['header', 'mobile', 'footer_1', 'footer_2'];
    public const LEGAL = ['privacy', 'cookies', 'terms'];

    public static function href(object|array $i): string
    {
        $i = (object) $i;
        return match ($i->type) {
            'page'              => in_array($i->target_id, self::LEGAL, true) ? '/' . $i->target_id : '/p/' . $i->target_id,
            'property_category' => '/properties?type=' . rawurlencode((string) $i->target_id),
            'anchor'            => rtrim((string) ($i->url ?: '/'), '#') . '#' . $i->target_id,
            default             => (string) $i->url,
        };
    }

    /** All menus for the public site (visible items only), cached until a menu changes. */
    public static function publicMenus(): array
    {
        $v = Settings::get('menu_version', 1);
        return Cache::rememberForever("lh_menus_$v", function () {
            $menus = DB::table('menus')->get()->keyBy('id');
            // Hidden items are skipped; links to hidden (unpublished) pages are skipped too
            $published = DB::table('pages')->where('status', 'published')->pluck('slug')->flip();
            $items = DB::table('menu_items')->where('visible', 1)->orderBy('sort_order')->orderBy('id')->get()
                ->filter(fn ($i) => $i->type !== 'page' || isset($published[$i->target_id]));
            $out = [];
            foreach ($menus as $m) {
                // A hidden menu renders nothing (e.g. hide a footer column)
                $out[$m->location] = ['name' => $m->name, 'items' => ($m->visible ?? 1) ? self::tree($items->where('menu_id', $m->id)->values()->all(), true) : []];
            }
            return $out;
        });
    }

    /** Build a 2-level tree. $public strips admin-only fields. */
    public static function tree(array $items, bool $public = false, $parent = null, int $depth = 0): array
    {
        $out = [];
        foreach ($items as $i) {
            if ((int) $i->parent_id !== (int) $parent || ($parent === null && $i->parent_id !== null)) continue;
            $node = $public
                ? ['label' => $i->label, 'href' => self::href($i), 'new_tab' => (bool) $i->open_in_new_tab, 'icon' => $i->icon, 'style' => $i->style]
                : (array) $i + ['href' => self::href($i)];
            $node['children'] = $depth < 1 ? self::tree($items, $public, $i->id, $depth + 1) : [];
            $out[] = $node;
        }
        return $out;
    }

    public static function changed(): void
    {
        $v = Settings::bump('menu_version');
        Realtime::public('menu_updated', ['version' => $v]);
    }
}
