<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\Activity;
use App\Support\Html;
use App\Support\Promotions;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Admin › Promotions (section "promotions"): popup banners with images, button, dates, frequency + analytics.
 *   GET    api/admin/promotions
 *   POST   api/admin/promotions                 create / update
 *   POST   api/admin/promotions/{id}/active     {active: 0|1}
 *   GET    api/admin/promotions/{id}/stats      daily views / clicks (last 30 days)
 *   DELETE api/admin/promotions/{id}
 */
class PromotionController extends Controller
{
    private function row(object $p): array
    {
        $a = (array) $p;
        $a['images'] = Promotions::images($p->images);
        $a['thumbs'] = array_map(fn ($i) => Controller::img($i), $a['images']);
        $a['state'] = Promotions::status($p);
        $a['ctr'] = $p->views ? round($p->clicks / $p->views * 100, 1) : 0;
        return $a;
    }

    public function index()
    {
        $rows = DB::table('promotions as p')->leftJoin('users as u', 'u.id', '=', 'p.created_by')
            ->select('p.*', 'u.name as created_by_name')->orderByDesc('p.active')->orderByDesc('p.priority')->orderByDesc('p.id')->limit(500)->get();
        $since = now()->subDays(29)->toDateString();
        $d30 = DB::table('promotion_daily')->where('day', '>=', $since)->selectRaw('COALESCE(SUM(views),0) v, COALESCE(SUM(clicks),0) c')->first();
        return response()->json(['rows' => $rows->map(fn ($p) => $this->row($p)), 'totals' => [
            'live' => $rows->filter(fn ($p) => Promotions::status($p) === 'live')->count(),
            'views_30' => (int) $d30->v, 'clicks_30' => (int) $d30->c,
            'ctr_30' => $d30->v ? round($d30->c / $d30->v * 100, 1) : 0,
        ]]);
    }

    private function dt($v, string $label): ?string
    {
        if ($v === null || $v === '') return null;
        $d = \DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', (string) $v, new \DateTimeZone(config('app.timezone')));
        if (!$d) $this->fail("Please enter a valid $label.", 422);
        return $d->format('Y-m-d H:i:s');
    }

    public function save(Request $r)
    {
        $u = $this->staff();
        $this->throttle('promo-save:' . $u->id, 60, 600);
        $id = (int) $r->input('id');
        if ($id && !DB::table('promotions')->where('id', $id)->exists()) $this->fail('Promotion not found.', 404);

        $title = Html::text($r->input('title'), 160);
        if ($title === '') $this->fail('Please enter a title.', 422);
        $desc = Html::clean((string) $r->input('description'), 20000);
        $images = [];
        foreach ((array) $r->input('images', []) as $img) {
            $clean = Html::image(is_array($img) ? ($img['src'] ?? '') : (string) $img);
            if ($clean !== '') $images[] = $clean;
        }
        $images = array_slice(array_values(array_unique($images)), 0, 10);
        if (!$images && trim(strip_tags($desc)) === '') $this->fail('Add at least one image or a description.', 422);
        $label = Html::text($r->input('button_label'), 60);
        $url = Html::url($r->input('button_url'));
        if ($r->filled('button_url') && $url === '') $this->fail('The button link must start with /, # or https://.', 422);
        if ($label !== '' && $url === '') $this->fail('Add a link for the button, or clear the button label.', 422);
        $starts = $this->dt($r->input('starts_at'), 'start date');
        $ends = $this->dt($r->input('ends_at'), 'end date');
        if ($starts && $ends && $ends <= $starts) $this->fail('The end date must be after the start date.', 422);

        $data = [
            'title' => $title, 'description' => $desc ?: null, 'images' => json_encode($images, JSON_UNESCAPED_SLASHES),
            'button_label' => $label ?: null, 'button_url' => $url ?: null,
            'placement' => in_array($r->input('placement'), Promotions::PLACES, true) ? $r->input('placement') : 'site',
            'frequency' => in_array($r->input('frequency'), Promotions::FREQ, true) ? $r->input('frequency') : 'daily',
            'delay_seconds' => max(0, min(60, (int) $r->input('delay_seconds', 4))),
            'starts_at' => $starts, 'ends_at' => $ends, 'active' => $r->boolean('active') ? 1 : 0,
            'priority' => max(-100, min(100, (int) $r->input('priority', 0))),
        ];
        if ($id) DB::table('promotions')->where('id', $id)->update($data);
        else $id = (int) DB::table('promotions')->insertGetId($data + ['created_by' => $u->id, 'created_at' => now()]);
        $this->changed($id, $r->input('id') ? 'update' : 'create');
        return response()->json(['ok' => true, 'row' => $this->row(DB::table('promotions')->find($id))]);
    }

    public function active(Request $r, int $id)
    {
        $n = DB::table('promotions')->where('id', $id)->update(['active' => $r->boolean('active') ? 1 : 0]);
        if (!$n && !DB::table('promotions')->where('id', $id)->exists()) $this->fail('Promotion not found.', 404);
        $this->changed($id, $r->boolean('active') ? 'activate' : 'deactivate');
        return response()->json(['ok' => true, 'row' => $this->row(DB::table('promotions')->find($id))]);
    }

    public function stats(int $id)
    {
        $p = DB::table('promotions')->find($id) ?? $this->fail('Promotion not found.', 404);
        $rows = DB::table('promotion_daily')->where('promotion_id', $id)->where('day', '>=', now()->subDays(29)->toDateString())->get()->keyBy('day');
        $series = [];
        for ($i = 29; $i >= 0; $i--) {
            $d = now()->subDays($i)->toDateString();
            $series[] = ['d' => $d, 'views' => (int) ($rows[$d]->views ?? 0), 'clicks' => (int) ($rows[$d]->clicks ?? 0), 'closes' => (int) ($rows[$d]->closes ?? 0)];
        }
        return response()->json(['series' => $series, 'row' => $this->row($p)]);
    }

    public function destroy(int $id)
    {
        if (!DB::table('promotions')->where('id', $id)->delete()) $this->fail('Promotion not found.', 404);
        $this->changed($id, 'delete');
        return response()->json(['ok' => true]);
    }

    private function changed(int $id, string $action): void
    {
        Promotions::forget();
        Activity::log((int) $this->staff()->id, $action, 'promotions', $id);
        Realtime::staff('promotions', ['action' => $action, 'id' => $id]);
        Realtime::public('content_updated', ['entity' => 'promotions', 'id' => $id]);
    }
}
