<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\Activity;
use App\Support\Appearance;
use App\Support\Html;
use App\Support\Menus;
use App\Support\PropertyData;
use App\Support\Realtime;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Admin > Menus (drag-and-drop tree) and Admin > Appearance. */
class MenusController extends Controller
{
    public function index()
    {
        $menus = DB::table('menus')->orderByRaw("FIELD(location,'header','mobile','footer_1','footer_2')")->get();
        $items = DB::table('menu_items')->orderBy('sort_order')->orderBy('id')->get();
        return response()->json([
            'menus' => $menus->map(fn ($m) => (array) $m + ['items' => Menus::tree($items->where('menu_id', $m->id)->values()->all())]),
            'pages' => DB::table('pages')->orderBy('type')->orderBy('title')->get(['slug', 'title', 'type', 'status']),
            'categories' => PropertyData::TYPES,
        ]);
    }

    /** Replace one menu's whole tree: {name, items:[{label,type,target_id,url,open_in_new_tab,icon,style,visible,children:[...]}]} */
    public function save(Request $r, int $id)
    {
        $menu = DB::table('menus')->where('id', $id)->first() ?? $this->fail('Menu not found.', 404);
        $items = (array) $r->input('items', []);
        if (count($items) > 40) $this->fail('A menu can have at most 40 main items.', 422);

        $clean = function (array $i, int $depth) {
            $label = Html::text($i['label'] ?? '', 80);
            if ($label === '') $this->fail('Every menu item needs a label.', 422);
            $type = in_array($i['type'] ?? '', ['page', 'property_category', 'anchor', 'custom_url'], true) ? $i['type'] : 'custom_url';
            $row = ['label' => $label, 'type' => $type, 'target_id' => null, 'url' => null,
                'open_in_new_tab' => !empty($i['open_in_new_tab']) ? 1 : 0, 'icon' => preg_replace('/[^a-z0-9_-]/', '', strtolower((string) ($i['icon'] ?? ''))) ?: null,
                'style' => in_array($i['style'] ?? '', ['button', 'search'], true) ? $i['style'] : 'link', 'visible' => ($i['visible'] ?? true) ? 1 : 0];
            switch ($type) {
                case 'page':
                    $slug = (string) ($i['target_id'] ?? '');
                    if (!DB::table('pages')->where('slug', $slug)->exists()) $this->fail("\"$label\": choose a page.", 422);
                    $row['target_id'] = $slug; break;
                case 'property_category':
                    if (!in_array($i['target_id'] ?? '', PropertyData::TYPES, true)) $this->fail("\"$label\": choose a property category.", 422);
                    $row['target_id'] = $i['target_id']; break;
                case 'anchor':
                    $a = preg_replace('/[^a-z0-9_-]/', '', strtolower((string) ($i['target_id'] ?? '')));
                    if ($a === '') $this->fail("\"$label\": enter the section ID (e.g. contact).", 422);
                    $u = Html::url($i['url'] ?? '/') ?: '/';
                    if (!str_starts_with($u, '/')) $this->fail("\"$label\": the page for an anchor must be an internal path like /about.", 422);
                    $row['target_id'] = $a; $row['url'] = $u; break;
                default:
                    $u = Html::url($i['url'] ?? '');
                    if ($u === '') $this->fail("\"$label\": enter a link starting with http://, https:// or / (internal path).", 422);
                    $row['url'] = $u;
            }
            return $row;
        };

        DB::transaction(function () use ($id, $items, $clean, $r) {
            DB::table('menu_items')->where('menu_id', $id)->delete();
            foreach (array_values($items) as $i => $item) {
                if (!is_array($item)) continue;
                $pid = DB::table('menu_items')->insertGetId($clean($item, 0) + ['menu_id' => $id, 'sort_order' => $i]);
                foreach (array_values(array_slice((array) ($item['children'] ?? []), 0, 30)) as $j => $child) {
                    if (is_array($child)) DB::table('menu_items')->insert($clean($child, 1) + ['menu_id' => $id, 'parent_id' => $pid, 'sort_order' => $j]);
                }
            }
            if ($name = Html::text($r->input('name', ''), 80)) DB::table('menus')->where('id', $id)->update(['name' => $name]);
        });
        Activity::log((int) $this->staff()->id, 'update', 'menus', $id);
        Menus::changed();
        Realtime::staff('menus', ['action' => 'updated', 'id' => $id]);
        return $this->index();
    }

    /** Quick show/hide for a whole menu: {visible: true|false} */
    public function toggleMenu(Request $r, int $id)
    {
        if (!DB::table('menus')->where('id', $id)->exists()) $this->fail('Menu not found.', 404);
        DB::table('menus')->where('id', $id)->update(['visible' => $r->boolean('visible') ? 1 : 0]);
        Activity::log((int) $this->staff()->id, $r->boolean('visible') ? 'show' : 'hide', 'menus', $id);
        Menus::changed();
        Realtime::staff('menus', ['action' => 'updated', 'id' => $id]);
        return response()->json(['ok' => true]);
    }

    /** Quick show/hide for one main item or submenu item (hiding a main item hides its submenu too). */
    public function toggleItem(Request $r, int $id)
    {
        $item = DB::table('menu_items')->where('id', $id)->first() ?? $this->fail('Menu item not found.', 404);
        DB::table('menu_items')->where('id', $id)->update(['visible' => $r->boolean('visible') ? 1 : 0]);
        Activity::log((int) $this->staff()->id, $r->boolean('visible') ? 'show' : 'hide', 'menu_item', $id);
        Menus::changed();
        Realtime::staff('menus', ['action' => 'updated', 'id' => (int) $item->menu_id]);
        return response()->json(['ok' => true]);
    }

    /* ---------- Appearance ---------- */
    public function appearance()
    {
        return response()->json(['appearance' => Appearance::get(), 'defaults' => Appearance::DEFAULTS, 'fonts' => array_map(fn ($f) => $f[0] . ' + ' . $f[1], Appearance::FONTS),
            'logo' => Settings::get('logo'), 'favicon' => Settings::get('favicon'), 'footer_text' => Settings::get('footer_text'), 'version' => (int) Settings::get('appearance_version', 1)]);
    }

    public function saveAppearance(Request $r)
    {
        if ($r->boolean('reset')) {
            $a = Appearance::DEFAULTS;
        } else {
            [$a, $errors] = Appearance::clean((array) $r->input('appearance', []));
            if ($errors) $this->fail(implode(' ', $errors), 422);
        }
        $extra = [];
        foreach (['logo', 'favicon'] as $k) {
            if ($r->has($k)) {
                $v = Html::image($r->input($k));
                if ($v === '') $this->fail("The $k must be an uploaded image or an https:// link.", 422);
                $extra[$k] = $v;
            }
        }
        if ($r->has('footer_text')) $extra['footer_text'] = Html::text($r->input('footer_text'), 400);
        Settings::set(['appearance' => json_encode($a)] + $extra);
        $v = Settings::bump('appearance_version');
        Activity::log((int) $this->staff()->id, 'update', 'appearance');
        Realtime::public('appearance_updated', ['version' => $v]);
        Realtime::staff('appearance', ['action' => 'updated', 'version' => $v]);
        return $this->appearance();
    }
}
