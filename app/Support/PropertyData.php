<?php

namespace App\Support;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;

/** Shared property queries + formatting for the website, member area and admin. */
class PropertyData
{
    public const TYPES = ['sale', 'rent', 'airbnb', 'land'];
    public const STATUSES = ['available', 'reserved', 'sold', 'rented', 'hidden'];
    public const CATEGORIES = ['House', 'Townhouse', 'Apartment', 'Studio', 'Land', 'Commercial', 'Hostel'];
    public const CARD_COLS = ['p.id', 'p.title', 'p.type', 'p.category', 'p.location', 'p.price', 'p.beds', 'p.baths', 'p.size', 'p.furnishing', 'p.status', 'p.featured', 'p.image', 'p.posted_by', 'p.created_at'];

    /** Only approved, not hidden listings are public. Sold/rented stay visible with a badge. */
    public static function publicQuery()
    {
        return DB::table('properties as p')->where('p.review_status', 'approved')->where('p.status', '!=', 'hidden');
    }

    /** Attach cover image + photo count to a list of property rows. */
    public static function withCovers($rows): array
    {
        $rows = collect($rows);
        if ($rows->isEmpty()) return [];
        $imgs = DB::table('property_images')->whereIn('property_id', $rows->pluck('id'))
            ->orderByDesc('is_cover')->orderBy('sort_order')->get()->groupBy('property_id');
        return $rows->map(function ($p) use ($imgs) {
            $list = $imgs[$p->id] ?? collect();
            $cover = $list->first();
            $p = (array) $p;
            $p['cover'] = Controller::img($cover->path ?? $p['image'] ?? null);
            $p['cover_thumb'] = Controller::img($cover->thumb ?? $cover->path ?? $p['image'] ?? null);
            $p['photo_count'] = $list->count();
            $p['price'] = $p['price'] !== null ? (float) $p['price'] : null;
            return $p;
        })->all();
    }

    public static function images(int $id): array
    {
        return DB::table('property_images')->where('property_id', $id)->orderByDesc('is_cover')->orderBy('sort_order')->orderBy('id')->get()
            ->map(fn ($i) => ['id' => (int) $i->id, 'src' => Controller::img($i->path), 'thumb' => Controller::img($i->thumb ?: $i->path),
                'path' => $i->path, 'alt' => $i->alt, 'width' => $i->width, 'height' => $i->height, 'is_cover' => (bool) $i->is_cover])->all();
    }

    public static function features($raw): array
    {
        $f = json_decode((string) $raw, true);
        if (!is_array($f)) $f = preg_split('/\r\n|\n|,/', (string) $raw);
        return array_values(array_filter(array_map(fn ($x) => Html::text($x, 80), $f)));
    }

    /** Keep properties.image in sync with the cover photo (used by older pages and share previews). */
    public static function syncCover(int $id): void
    {
        $c = DB::table('property_images')->where('property_id', $id)->orderByDesc('is_cover')->orderBy('sort_order')->first();
        if ($c && !$c->is_cover) DB::table('property_images')->where('id', $c->id)->update(['is_cover' => 1]);
        DB::table('properties')->where('id', $id)->update(['image' => $c->path ?? null]);
    }
}
