<?php

namespace App\Http\Controllers\Member;

use App\Http\Controllers\Controller;
use App\Support\ImageStore;
use App\Support\PropertyData;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** "Post a property" for members: draft between steps, photos, submit for review, my listings. */
class ListingController extends Controller
{
    public const MAX_PHOTOS = 12;

    /** Clean listing fields from user input (shared with the admin). Only keys present in $in are returned. */
    public static function fields(array $in): array
    {
        $out = [];
        $txt = function ($k, $n) use ($in, &$out) {
            if (array_key_exists($k, $in)) $out[$k] = mb_substr(trim(strip_tags((string) $in[$k])), 0, $n) ?: null;
        };
        $txt('title', 200); $txt('location', 200); $txt('beds', 10); $txt('baths', 10); $txt('size', 60); $txt('furnishing', 60);
        $txt('map_query', 255); $txt('meta_title', 200); $txt('meta_description', 300);
        if (array_key_exists('description', $in)) $out['description'] = mb_substr(trim(strip_tags((string) $in['description'])), 0, 5000) ?: null;
        if (array_key_exists('type', $in)) $out['type'] = in_array($in['type'], PropertyData::TYPES, true) ? $in['type'] : 'sale';
        if (array_key_exists('category', $in)) $out['category'] = in_array($in['category'], PropertyData::CATEGORIES, true) ? $in['category'] : null;
        if (array_key_exists('price', $in)) {
            $p = is_numeric($in['price']) ? (float) $in['price'] : null;
            $out['price'] = ($p !== null && $p >= 0 && $p < 1e12) ? $p : null;
        }
        if (array_key_exists('features', $in)) {
            $f = is_array($in['features']) ? $in['features'] : preg_split('/\r\n|\n|,/', (string) $in['features']);
            $f = array_slice(array_values(array_unique(array_filter(array_map(fn ($x) => mb_substr(trim(strip_tags((string) $x)), 0, 80), $f)))), 0, 30);
            $out['features'] = json_encode($f, JSON_UNESCAPED_UNICODE);
        }
        if (array_key_exists('youtube', $in)) {
            $v = trim((string) $in['youtube']);
            $id = \App\Support\Html::youtube($v);
            if ($v !== '' && $id === '') abort(response()->json(['error' => 'Please paste a valid YouTube link (for example https://youtu.be/abc123XYZ00).'], 422));
            $out['youtube'] = $id ?: null;
        }
        if (isset($out['title']) && $out['title'] === null) abort(response()->json(['error' => 'Please enter a title.'], 422));
        return $out;
    }

    private function own(int $id): object
    {
        $p = DB::table('properties')->where('id', $id)->where('member_id', $this->member()->id)->where('posted_by', 'member')->first();
        if (!$p) $this->fail('Listing not found.', 404);
        return $p;
    }

    public function index()
    {
        $mid = $this->member()->id;
        $rows = DB::table('properties as p')->where('p.member_id', $mid)->where('p.posted_by', 'member')
            ->leftJoin('users as h', fn ($j) => $j->on('h.id', '=', 'p.handler_id')->where('h.active', '=', 1))
            ->select([...PropertyData::CARD_COLS, 'p.views', 'p.review_status', 'p.review_reason', 'p.wizard_step', 'p.submitted_at', 'p.updated_at', 'h.name as handler_full'])
            ->selectSub(fn ($q) => $q->from('leads')->whereColumn('leads.property_id', 'p.id')->selectRaw('COUNT(*)'), 'enquiries')
            ->selectSub(fn ($q) => $q->from('tour_bookings')->whereColumn('tour_bookings.property_id', 'p.id')->selectRaw('COUNT(*)'), 'tours')
            ->orderByDesc('p.id')->get();
        // The owner sees only the first name of the Leonards Homes staff member handling the listing
        $rows = array_map(function ($p) {
            $p['handler'] = $p['handler_full'] ? explode(' ', trim($p['handler_full']))[0] : null;
            unset($p['handler_full']);
            return $p;
        }, PropertyData::withCovers($rows));
        return response()->json(['rows' => $rows]);
    }

    public function show(int $id)
    {
        $p = (array) $this->own($id);
        $p['features'] = PropertyData::features($p['features']);
        $p['images'] = PropertyData::images($id);
        return response()->json($p);
    }

    public function store(Request $r)
    {
        $this->throttle('mlist:' . $this->member()->id, 20, 3600, 'You have started many listings in the last hour. Please finish one first.');
        if (DB::table('properties')->where('member_id', $this->member()->id)->where('review_status', 'draft')->count() >= 5) {
            $this->fail('You already have 5 drafts. Please finish or delete one first.', 422);
        }
        $data = self::fields($r->all());
        if (empty($data['title'])) $this->fail('Please enter a title.', 422);
        $data += ['type' => 'sale', 'status' => 'available', 'featured' => 0, 'posted_by' => 'member', 'member_id' => $this->member()->id,
                  'review_status' => 'draft', 'wizard_step' => max(1, min(5, (int) $r->input('wizard_step', 2))), 'created_at' => now()];
        $id = DB::table('properties')->insertGetId($data);
        return $this->show($id);
    }

    public function update(Request $r, int $id)
    {
        $p = $this->own($id);
        $data = self::fields($r->all());
        if ($r->has('wizard_step')) $data['wizard_step'] = max(1, min(5, (int) $r->input('wizard_step')));
        // Editing a live listing sends it back for review, so changes are checked too
        $note = null;
        if ($p->review_status === 'approved' && array_diff_key($data, ['wizard_step' => 1])) {
            $data['review_status'] = 'pending'; $data['submitted_at'] = now(); $note = 'Your changes were sent for review. The listing stays hidden until approved.';
            Realtime::staff('review', ['action' => 'submitted', 'id' => $id, 'toast' => "Listing edited, needs review: {$p->title}"]);
        }
        if ($data) DB::table('properties')->where('id', $id)->update($data);
        return response()->json(['ok' => true, 'note' => $note] + json_decode($this->show($id)->getContent(), true));
    }

    public function submit(int $id)
    {
        $p = $this->own($id);
        if (!in_array($p->review_status, ['draft', 'rejected', 'changes_requested'], true)) $this->fail('This listing is already submitted.', 422);
        $missing = [];
        if (!$p->title) $missing[] = 'title';
        if (!$p->location) $missing[] = 'location';
        if (!$p->description || mb_strlen($p->description) < 30) $missing[] = 'a description (at least 30 characters)';
        if (!DB::table('property_images')->where('property_id', $id)->exists()) $missing[] = 'at least one photo';
        if ($missing) $this->fail('Please add ' . implode(', ', $missing) . ' before submitting.', 422);
        DB::table('properties')->where('id', $id)->update(['review_status' => 'pending', 'review_reason' => null, 'submitted_at' => now(), 'wizard_step' => 5]);
        Realtime::staff('review', ['action' => 'submitted', 'id' => $id, 'toast' => "New listing for review: {$p->title}"]);
        return response()->json(['ok' => true]);
    }

    public function setStatus(Request $r, int $id)
    {
        $p = $this->own($id);
        $status = $r->input('status');
        if (!in_array($status, ['available', 'sold', 'rented'], true)) $this->fail('Invalid status.', 422);
        if ($p->review_status !== 'approved') $this->fail('Only live listings can be marked sold or rented.', 422);
        DB::table('properties')->where('id', $id)->update(['status' => $status]);
        Realtime::public('property_status', ['id' => $id, 'status' => $status]);
        Realtime::staff('properties', ['action' => 'saved', 'id' => $id, 'toast' => "{$p->title} marked $status by its owner"]);
        return response()->json(['ok' => true]);
    }

    public function destroy(int $id)
    {
        $p = $this->own($id);
        foreach (DB::table('property_images')->where('property_id', $id)->get() as $img) ImageStore::delete($img->path, $img->thumb);
        DB::table('properties')->where('id', $id)->delete();
        if ($p->review_status === 'approved') Realtime::public('property_status', ['id' => $id, 'status' => 'hidden']);
        Realtime::staff('review', ['action' => 'deleted', 'id' => $id]);
        return response()->json(['ok' => true]);
    }

    /* ---------- Photos (shared logic with the admin) ---------- */
    public static function addPhoto(Request $r, int $id): array
    {
        if (DB::table('property_images')->where('property_id', $id)->count() >= self::MAX_PHOTOS) {
            abort(response()->json(['error' => 'You can add up to ' . self::MAX_PHOTOS . ' photos.'], 422));
        }
        $file = $r->file('photo');
        if (!$file) abort(response()->json(['error' => 'Please choose a photo.'], 422));
        try {
            $img = ImageStore::store($file, 'properties');
        } catch (\RuntimeException $e) {
            abort(response()->json(['error' => $e->getMessage()], 422));
        }
        $isFirst = !DB::table('property_images')->where('property_id', $id)->exists();
        $pid = DB::table('property_images')->insertGetId([
            'property_id' => $id, 'path' => $img['path'], 'thumb' => $img['thumb'], 'width' => $img['width'], 'height' => $img['height'],
            'alt' => mb_substr(trim(strip_tags((string) $r->input('alt'))), 0, 200) ?: null,
            'sort_order' => (int) DB::table('property_images')->where('property_id', $id)->max('sort_order') + 1, 'is_cover' => $isFirst ? 1 : 0,
        ]);
        PropertyData::syncCover($id);
        return ['id' => $pid, 'images' => PropertyData::images($id)];
    }

    public static function orderPhotos(Request $r, int $id): array
    {
        $ids = array_map('intval', (array) $r->input('order', []));
        foreach ($ids as $i => $imgId) DB::table('property_images')->where('id', $imgId)->where('property_id', $id)->update(['sort_order' => $i]);
        if ($cover = (int) $r->input('cover')) {
            if (DB::table('property_images')->where('id', $cover)->where('property_id', $id)->exists()) {
                DB::table('property_images')->where('property_id', $id)->update(['is_cover' => DB::raw('id = ' . $cover)]);
            }
        }
        PropertyData::syncCover($id);
        return ['images' => PropertyData::images($id)];
    }

    public static function removePhoto(int $id, int $photo): array
    {
        $img = DB::table('property_images')->where('id', $photo)->where('property_id', $id)->first();
        if ($img) {
            ImageStore::delete($img->path, $img->thumb);
            DB::table('property_images')->where('id', $photo)->delete();
            PropertyData::syncCover($id);
        }
        return ['images' => PropertyData::images($id)];
    }

    public function photoAdd(Request $r, int $id)    { $this->own($id); $this->throttle('mphoto:' . $this->member()->id, 120, 3600); return response()->json(self::addPhoto($r, $id)); }
    public function photoOrder(Request $r, int $id)  { $this->own($id); return response()->json(self::orderPhotos($r, $id)); }
    public function photoRemove(int $id, int $photo) { $this->own($id); return response()->json(self::removePhoto($id, $photo)); }

    /**
     * Interest in this member's listings: COUNTS ONLY.
     * Leonards Homes' sales team handles every enquiry, viewing and negotiation, so the owner never
     * receives buyers' or tenants' names, phone numbers, emails or messages.
     */
    public function inbox()
    {
        $mid = $this->member()->id;
        $ids = DB::table('properties')->where('member_id', $mid)->where('posted_by', 'member')->pluck('title', 'id');
        $views = DB::table('properties')->where('member_id', $mid)->where('posted_by', 'member')->pluck('views', 'id');
        $leads = DB::table('leads')->whereIn('property_id', $ids->keys())->selectRaw('property_id, COUNT(*) n, MAX(created_at) last')->groupBy('property_id')->get()->keyBy('property_id');
        $tours = DB::table('tour_bookings')->whereIn('property_id', $ids->keys())->selectRaw("property_id, COUNT(*) n, SUM(status = 'completed') done, MAX(created_at) last")->groupBy('property_id')->get()->keyBy('property_id');
        $rows = [];
        foreach ($ids as $id => $title) {
            $l = $leads[$id] ?? null; $t = $tours[$id] ?? null;
            $rows[] = ['id' => (int) $id, 'title' => $title, 'views' => (int) ($views[$id] ?? 0), 'enquiries' => (int) ($l->n ?? 0), 'tours' => (int) ($t->n ?? 0),
                'viewings_done' => (int) ($t->done ?? 0), 'last' => max((string) ($l->last ?? ''), (string) ($t->last ?? '')) ?: null];
        }
        usort($rows, fn ($a, $b) => strcmp((string) $b['last'], (string) $a['last']));
        return response()->json(['rows' => $rows, 'views' => array_sum(array_column($rows, 'views')),
            'enquiries' => array_sum(array_column($rows, 'enquiries')), 'tours' => array_sum(array_column($rows, 'tours'))]);
    }
}
