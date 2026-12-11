<?php

namespace App\Http\Controllers;

use App\Support\Appearance;
use App\Support\Menus;
use App\Support\PropertyData;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Public website content (read-only, no personal data). */
class PublicController extends Controller
{
    /** Everything every page needs: settings, menus, appearance options, CSRF token. */
    /** Build id (manifest time): open tabs compare it with theirs and offer a reload after a new build. */
    public static function buildId(): string
    {
        return (string) (@filemtime(public_path('build/manifest.json')) ?: 'dev');
    }

    public function build()
    {
        return response()->json(['build' => self::buildId()])->header('Cache-Control', 'no-store');
    }

    public function site(Request $r)
    {
        $a = Appearance::get();
        return response()->json([
            'settings'   => Settings::publicSettings() + ['pay_online' => PaymentController::ready() ? '1' : '0',
                'tour_hold' => (string) \App\Support\TourCapacity::HOLD_MINUTES,   // minutes an unpaid "Pay now" slot is kept
                // Test keys: Paystack only accepts its test card / test MoMo numbers, so the site says which to use
                'pay_test' => PaymentController::ready() && str_starts_with((string) \App\Support\TourPayments::secret(), 'sk_test_') ? '1' : '0'],
            'menus'      => Menus::publicMenus(),
            'appearance' => ['whatsapp' => $a['whatsapp'], 'animations' => $a['animations'], 'version' => Settings::get('appearance_version', 1)],
            'csrf'       => csrf_token(),
            'member'     => $this->member()?->only(['id', 'name']),
        ]);
    }

    public function home()
    {
        $props = PropertyData::publicQuery()->select(PropertyData::CARD_COLS)
            ->orderByDesc('p.featured')->orderByRaw("FIELD(p.status,'available','reserved','sold','rented')")->orderByDesc('p.created_at')->limit(12)->get();
        return response()->json([
            'slides'       => DB::table('slides')->where('active', 1)->orderBy('sort_order')->orderBy('id')->get()
                                ->map(fn ($s) => (array) $s + ['src' => self::img($s->image)]),
            'properties'   => PropertyData::withCovers($props),
            'services'     => DB::table('services')->where('active', 1)->orderBy('sort_order')->orderBy('id')->get(['id', 'title', 'description', 'icon']),
            'developments' => $this->developments(),
            'counts'       => ['listings' => PropertyData::publicQuery()->where('p.status', 'available')->count()],
        ])->header('Cache-Control', 'public, max-age=30');
    }

    public function about()
    {
        return response()->json([
            'team'         => DB::table('team')->where('active', 1)->orderBy('sort_order')->orderBy('id')->get(['id', 'name', 'role', 'bio', 'photo'])
                                ->map(fn ($t) => (array) $t + ['src' => self::img($t->photo)]),
            'values'       => DB::table('company_values')->orderBy('sort_order')->orderBy('id')->get(['id', 'title', 'description']),
            'methods'      => DB::table('methods')->orderBy('sort_order')->orderBy('id')->get(['id', 'title', 'description', 'image']),
            'developments' => $this->developments(),
            'services'     => DB::table('services')->where('active', 1)->count(),
        ])->header('Cache-Control', 'public, max-age=30');
    }

    private function developments()
    {
        return DB::table('developments')->where('active', 1)->orderBy('sort_order')->orderBy('id')->get(['id', 'name', 'category', 'image'])
            ->map(fn ($d) => (array) $d + ['src' => self::img($d->image)]);
    }

    /** Search + filter listings: ?type=&location=&category=&beds=&min=&max=&q=&page= */
    public function properties(Request $r)
    {
        $q = PropertyData::publicQuery()->select(PropertyData::CARD_COLS);
        if (in_array($r->query('type'), PropertyData::TYPES, true)) $q->where('p.type', $r->query('type'));
        if ($loc = trim((string) $r->query('location'))) $q->where('p.location', 'like', '%' . addcslashes($loc, '%_') . '%');
        if (in_array($r->query('category'), PropertyData::CATEGORIES, true)) $q->where('p.category', $r->query('category'));
        if ($beds = (int) $r->query('beds')) $q->whereRaw('CAST(p.beds AS DECIMAL(4,1)) >= ?', [$beds]);
        if (is_numeric($r->query('min'))) $q->where('p.price', '>=', (float) $r->query('min'));
        if (is_numeric($r->query('max'))) $q->where('p.price', '<=', (float) $r->query('max'));
        if ($s = trim((string) $r->query('q'))) {
            $like = '%' . addcslashes(mb_substr($s, 0, 80), '%_') . '%';
            $q->where(fn ($w) => $w->where('p.title', 'like', $like)->orWhere('p.location', 'like', $like)->orWhere('p.description', 'like', $like));
        }
        if ($r->boolean('available')) $q->where('p.status', 'available');
        $sort = $r->query('sort');
        if ($sort === 'price_asc') $q->orderByRaw('p.price IS NULL, p.price ASC');
        elseif ($sort === 'price_desc') $q->orderByDesc('p.price');
        else $q->orderByRaw("FIELD(p.status,'available','reserved','sold','rented')")->orderByDesc('p.featured')->orderByDesc('p.created_at');

        // 6 per page by default ("Load more" adds 6), per_page=all returns everything (capped at 500)
        $per = $r->query('per_page') === 'all' ? 500 : max(1, min(48, (int) $r->query('per_page', 6)));
        $page = max(1, (int) $r->query('page', 1));
        $total = (clone $q)->count();
        $rows = $q->forPage($page, $per)->get();
        return response()->json([
            'rows' => PropertyData::withCovers($rows), 'total' => $total, 'page' => $page, 'per_page' => $per, 'pages' => (int) ceil($total / $per),
            'has_more' => $page * $per < $total,
            'locations' => PropertyData::publicQuery()->whereNotNull('p.location')->distinct()->orderBy('p.location')->limit(60)->pluck('p.location'),
        ]);
    }

    public function property(int $id)
    {
        $p = PropertyData::publicQuery()->leftJoin('members as m', 'm.id', '=', 'p.member_id')
            ->select('p.*', 'm.name as member_name', 'm.type as member_type', 'm.verified as member_verified')->where('p.id', $id)->first();
        if (!$p) return response()->json(['error' => 'This property is no longer available.'], 404);
        $this->countView($id);

        $similar = PropertyData::publicQuery()->select(PropertyData::CARD_COLS)->where('p.id', '!=', $id)->where('p.type', $p->type)
            ->orderByRaw('p.location = ? DESC', [$p->location])->orderByRaw("p.status = 'available' DESC")->orderByDesc('p.created_at')->limit(6)->get();

        $out = [
            'id' => (int) $p->id, 'title' => $p->title, 'type' => $p->type, 'category' => $p->category, 'location' => $p->location,
            'price' => $p->price !== null ? (float) $p->price : null, 'beds' => $p->beds, 'baths' => $p->baths, 'size' => $p->size,
            'furnishing' => $p->furnishing, 'status' => $p->status, 'description' => $p->description,
            'features' => PropertyData::features($p->features), 'map_query' => $p->map_query ?: $p->location,
            'images' => PropertyData::images($id), 'cover' => self::img($p->image),
            'video' => self::img($p->video ?? null), 'video_poster' => self::img($p->video_poster ?? null), 'youtube' => $p->youtube ?? null,
            // Owners are never named publicly: Leonards Homes markets the property and handles all negotiation
            'posted_by' => null, 'verified' => $p->posted_by !== 'member' || (bool) $p->member_verified,
            'created_at' => $p->created_at,
            'similar' => PropertyData::withCovers($similar),
        ];
        if (!$out['images'] && $p->image) $out['images'] = [['id' => 0, 'src' => self::img($p->image), 'thumb' => self::img($p->image), 'alt' => $p->title]];
        return response()->json($out)->header('Cache-Control', 'public, max-age=30');
    }

    /**
     * Count a property view: anonymous (nothing stored about the visitor), bots ignored,
     * and the same visitor counts once per property every 6 hours (hashed IP + browser in the cache).
     */
    private function countView(int $id): void
    {
        $r = request();
        if (\App\Support\UserAgent::isBot((string) $r->userAgent()) || $r->query('preview')) return;
        // One view per property per IP every 6 hours (changing the browser name doesn't count again),
        // and at most 60 counted views per IP per hour, so a script can't inflate an owner's numbers
        $ip = sha1($r->ip() . '|' . config('app.key'));
        if (\Illuminate\Support\Facades\RateLimiter::tooManyAttempts("pv-ip:$ip", 60)) return;
        if (\Illuminate\Support\Facades\Cache::add("pv:$id:$ip", 1, now()->addHours(6))) {
            \Illuminate\Support\Facades\RateLimiter::hit("pv-ip:$ip", 3600);
            DB::table('properties')->where('id', $id)->increment('views');
        }
    }

    /** Published custom or legal page by slug. */
    public function page(string $slug)
    {
        $p = DB::table('pages')->where('slug', $slug)->where('status', 'published')->first();
        if (!$p) return response()->json(['error' => 'Page not found.'], 404);
        return response()->json([
            'slug' => $p->slug, 'title' => $p->title, 'type' => $p->type, 'body' => $p->body,
            'sections' => json_decode((string) $p->sections, true) ?: [], 'updated_at' => $p->updated_at,
        ])->header('Cache-Control', 'public, max-age=30');
    }

    /** Data for page-builder blocks (property grid, team, services) used in custom pages. */
    public function blockData(Request $r)
    {
        $out = [];
        if ($r->boolean('services')) $out['services'] = DB::table('services')->where('active', 1)->orderBy('sort_order')->get(['id', 'title', 'description', 'icon']);
        if ($r->boolean('team')) $out['team'] = DB::table('team')->where('active', 1)->orderBy('sort_order')->get(['id', 'name', 'role', 'bio', 'photo'])->map(fn ($t) => (array) $t + ['src' => self::img($t->photo)]);
        if ($r->has('grid')) {
            $q = PropertyData::publicQuery()->select(PropertyData::CARD_COLS);
            if (in_array($r->query('type'), PropertyData::TYPES, true)) $q->where('p.type', $r->query('type'));
            if ($loc = trim((string) $r->query('location'))) $q->where('p.location', 'like', '%' . addcslashes($loc, '%_') . '%');
            $out['properties'] = PropertyData::withCovers($q->orderByRaw("p.status = 'available' DESC")->orderByDesc('p.featured')->orderByDesc('p.created_at')->limit(max(1, min(12, (int) $r->query('limit', 6))))->get());
        }
        return response()->json($out);
    }

    /** Brand settings as CSS variables (cached; the URL carries ?v=appearance_version). */
    public function appearanceCss()
    {
        return response(Appearance::css(), 200, ['Content-Type' => 'text/css; charset=utf-8', 'Cache-Control' => 'public, max-age=86400']);
    }
}
