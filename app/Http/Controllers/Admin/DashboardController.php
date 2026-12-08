<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Member\ListingController;
use App\Support\Activity;
use App\Support\ImageStore;
use App\Support\Perms;
use App\Support\PropertyData;
use App\Support\Realtime;
use App\Support\Settings;
use App\Support\TourPayments;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function stats()
    {
        $u = $this->staff();
        $agent = Perms::isAgent($u);
        $leads = fn () => DB::table('leads')->when($agent, fn ($q) => $q->where(fn ($w) => $w->whereNull('assigned_to')->orWhere('assigned_to', $u->id)));
        $tours = fn () => DB::table('tour_bookings')->when($agent, fn ($q) => $q->where('assigned_to', $u->id));
        $total = $leads()->count();
        return response()->json([
            'properties'     => DB::table('properties')->where('status', 'available')->where('review_status', 'approved')->count(),
            'leads_new'      => $leads()->where('status', 'new')->count(),
            'leads_week'     => $leads()->where('created_at', '>=', now()->subDays(7))->count(),
            'leads_total'    => $total,
            'closed'         => $leads()->where('status', 'closed')->count(),
            'tours_requested'=> $tours()->where('status', 'requested')->count(),
            'tours_upcoming' => $tours()->whereIn('status', ['requested', 'confirmed'])->where('tour_date', '>=', today())->count(),
            'tours_week'     => $tours()->where('created_at', '>=', now()->subDays(7))->count(),
            'pending_review' => Perms::can($u, 'review') ? DB::table('properties')->where('review_status', 'pending')->count() : null,
            'members'        => Perms::can($u, 'members') ? DB::table('members')->count() : null,
            'by_month'       => $leads()->selectRaw("DATE_FORMAT(created_at, '%b') AS m, COUNT(*) AS n")
                                  ->where('created_at', '>=', now()->startOfMonth()->subMonths(5))
                                  ->groupByRaw("YEAR(created_at), MONTH(created_at), DATE_FORMAT(created_at, '%b')")->orderByRaw('YEAR(created_at), MONTH(created_at)')->get(),
            'tours_by_month' => $tours()->selectRaw("DATE_FORMAT(created_at, '%b') AS m, COUNT(*) AS n")
                                  ->where('created_at', '>=', now()->startOfMonth()->subMonths(5))
                                  ->groupByRaw("YEAR(created_at), MONTH(created_at), DATE_FORMAT(created_at, '%b')")->orderByRaw('YEAR(created_at), MONTH(created_at)')->get(),
            'by_interest'    => $leads()->selectRaw('interest AS label, COUNT(*) AS n')->groupBy('interest')->orderByDesc('n')->get(),
            'tour_fees_month'=> Perms::can($u, 'tours') ? $this->feesThisMonth($u) : null,
        ] + $this->marketingStats($u, $leads));
    }

    /** "Tour fees this month": confirmed booking-fee payments (Paystack + recorded by staff), agents: their own tours. */
    private function feesThisMonth($u): array
    {
        $q = DB::table('tour_payments as p')->join('tour_bookings as t', 't.id', '=', 'p.tour_booking_id')
            ->where('p.status', 'paid')->where('p.paid_at', '>=', now()->startOfMonth())
            ->when(Perms::isAgent($u), fn ($w) => $w->where('t.assigned_to', $u->id));
        $r = $q->selectRaw('COALESCE(SUM(p.amount_pesewas),0) AS total, COUNT(*) AS n')->first();
        return ['total' => (int) $r->total, 'label' => TourPayments::ghs((int) $r->total), 'count' => (int) $r->n];
    }

    /** Owner leads, promotions and notification widgets (only for staff who can open those sections). */
    private function marketingStats($u, callable $leads): array
    {
        $out = ['owner_leads_new' => null, 'owner_leads_month' => null, 'promos_live' => null, 'promo_ctr' => 0, 'notes_read_rate' => null];
        if (Perms::can($u, 'leads')) {
            $out['owner_leads_new'] = $leads()->where('lead_type', 'owner')->where('status', 'new')->count();
            $out['owner_leads_month'] = $leads()->where('lead_type', 'owner')->where('created_at', '>=', now()->startOfMonth())->count();
        }
        if (Perms::can($u, 'promotions')) {
            $out['promos_live'] = collect(\App\Support\Promotions::live('site'))->merge(\App\Support\Promotions::live('dashboard'))->unique('id')->count();
            $d = DB::table('promotion_daily')->where('day', '>=', now()->subDays(29)->toDateString())->selectRaw('COALESCE(SUM(views),0) v, COALESCE(SUM(clicks),0) c')->first();
            $out['promo_ctr'] = $d->v ? round($d->c / $d->v * 100, 1) : 0;
        }
        if (Perms::can($u, 'notifications')) {
            $n = DB::table('notifications')->whereNotNull('campaign_id')->where('created_at', '>=', now()->subDays(30))
                ->selectRaw('COUNT(*) t, SUM(read_at IS NOT NULL) r')->first();
            $out['notes_read_rate'] = $n->t ? (int) round($n->r / $n->t * 100) : 0;
        }
        return $out;
    }

    /** Sidebar count badges. */
    public function badges()
    {
        $u = $this->staff();
        $agent = Perms::isAgent($u);
        return response()->json([
            'leads'  => Perms::can($u, 'leads') ? DB::table('leads')->where('status', 'new')->when($agent, fn ($q) => $q->where(fn ($w) => $w->whereNull('assigned_to')->orWhere('assigned_to', $u->id)))->count() : 0,
            'tours'  => Perms::can($u, 'tours') ? DB::table('tour_bookings')->where('status', 'requested')->when($agent, fn ($q) => $q->where('assigned_to', $u->id))->count() : 0,
            'review' => Perms::can($u, 'review') ? DB::table('properties')->where('review_status', 'pending')->count() : 0,
        ]);
    }

    /** Staff list for "assign to" menus. */
    public function staffList()
    {
        $dev = Perms::isDeveloper($this->staff());
        return response()->json(['rows' => DB::table('users')->where('active', 1)->when(!$dev, fn ($q) => $q->where('role', '!=', 'developer'))
            ->orderBy('name')->get(['id', 'name', 'role'])]);
    }

    public function activity()
    {
        $dev = Perms::isDeveloper($this->staff());
        $rows = DB::table('activity_log as a')->leftJoin('users as u', 'u.id', '=', 'a.user_id')
            ->when(!$dev, fn ($q) => $q->where(fn ($w) => $w->whereNull('u.role')->orWhere('u.role', '!=', 'developer')))
            ->orderByDesc('a.id')->limit(100)->get(['a.action', 'a.entity', 'a.entity_id', 'a.details', 'a.created_at', 'u.name']);
        return response()->json(['rows' => $rows]);
    }

    /* ---------- Site settings ---------- */
    private const SETTINGS = ['company_name', 'phone1', 'phone2', 'whatsapp', 'email', 'address', 'facebook', 'instagram', 'youtube', 'tiktok',
        'hero_title', 'hero_subtitle', 'hero_image', 'about_title', 'about_intro', 'about_image1', 'about_image2', 'vision', 'mission',
        'tour_blocked_days', 'tour_slots', 'tour_days_ahead', 'tour_max_per_day', 'tour_max_per_slot', 'analytics_full_ip', 'cookie_policy_version', 'footer_text',
        'owner_cta_enabled', 'owner_cta_title', 'owner_cta_text', 'handler_auto', 'handler_default'];
    /** Booking fee: saved only through saveTourFee() (Super Admin + Manager). */
    private const FEE_KEYS = ['tour_fee_enabled', 'tour_fee_amount', 'tour_fee_note', 'tour_fee_pay_now', 'tour_fee_pay_arrival', 'pay_momo_number', 'pay_momo_name'];

    public function settings()
    {
        return response()->json(['rows' => array_intersect_key(Settings::all(), array_flip(array_merge(self::SETTINGS, self::FEE_KEYS))),
            'paystack' => TourPayments::status(),
            'can_paystack' => $this->canPaystack(), 'can_fee' => $this->canFee()]);
    }

    /* ---------------- Tour booking fee (Super Admin + Manager) ---------------- */
    private function canFee(): bool
    {
        $u = $this->staff();
        return Perms::isDeveloper($u) || in_array($u->role, ['super_admin', 'manager'], true);
    }

    private function feeRows(): array
    {
        $s = Settings::all();
        $f = TourPayments::fee();
        return ['tour_fee_enabled' => ($s['tour_fee_enabled'] ?? '0') === '1' ? '1' : '0', 'tour_fee_amount' => number_format($f['amount'], 2, '.', ''),
            'tour_fee_note' => $f['note'], 'tour_fee_pay_now' => $f['pay_now'] ? '1' : '0', 'tour_fee_pay_arrival' => $f['pay_arrival'] ? '1' : '0',
            'pay_momo_number' => (string) ($s['pay_momo_number'] ?? ''), 'pay_momo_name' => (string) ($s['pay_momo_name'] ?? '')];
    }

    /** GET api/admin/settings/tour-fee */
    public function tourFee()
    {
        $u = $this->staff();
        if (!$this->canFee() && !Perms::can($u, 'settings') && !Perms::can($u, 'tours')) $this->fail('You do not have permission for this section.', 403);
        return response()->json(['rows' => $this->feeRows(), 'can_edit' => $this->canFee(), 'paystack' => TourPayments::status(), 'can_paystack' => $this->canPaystack(),
            'limits' => ['min' => TourPayments::MIN_FEE, 'max' => TourPayments::MAX_FEE]]);
    }

    /** POST api/admin/settings/tour-fee  {data:{tour_fee_enabled, tour_fee_amount, tour_fee_note, tour_fee_pay_now, tour_fee_pay_arrival, pay_momo_number, pay_momo_name}} */
    public function saveTourFee(Request $r)
    {
        if (!$this->canFee()) $this->fail('Only a Super Admin or Manager can change the booking fee.', 403);
        $this->throttle('tourfee:' . $this->staff()->id, 30, 600);
        $in = (array) $r->input('data', []);
        $old = $this->feeRows();
        $out = [];
        foreach (self::FEE_KEYS as $k) {
            if (!array_key_exists($k, $in)) continue;
            $v = mb_substr(trim(strip_tags((string) $in[$k])), 0, 300);
            if (in_array($k, ['tour_fee_enabled', 'tour_fee_pay_now', 'tour_fee_pay_arrival'], true)) $v = in_array($v, ['1', 'true'], true) ? '1' : '0';
            if ($k === 'tour_fee_amount') {
                if (!is_numeric($v) || !preg_match('/^\d+(\.\d{1,2})?$/', $v)) $this->fail('Enter the fee in cedis, like 1.00 (at most 2 decimals).', 422);
                if ((float) $v < TourPayments::MIN_FEE || (float) $v > TourPayments::MAX_FEE) $this->fail('The booking fee must be between GH₵ 0.10 and GH₵ 10,000.', 422);
                $v = number_format((float) $v, 2, '.', '');
            }
            if ($k === 'pay_momo_number') $v = mb_substr(preg_replace('/[^0-9+ ]/', '', $v), 0, 20);
            $out[$k] = $v;
        }
        $new = array_merge($old, $out);
        if ($new['tour_fee_pay_now'] === '0' && $new['tour_fee_pay_arrival'] === '0') $this->fail('Keep at least one payment option on ("Pay now" or "Pay on arrival").', 422);
        $changes = [];
        foreach ($new as $k => $v) if ((string) $old[$k] !== (string) $v) $changes[$k] = $v;
        if (!$changes) return response()->json(['ok' => true, 'rows' => $old, 'changed' => false]);
        Settings::set($changes);

        $label = ['tour_fee_enabled' => 'fee', 'tour_fee_pay_now' => 'pay now', 'tour_fee_pay_arrival' => 'pay on arrival'];
        $parts = [];
        if (isset($changes['tour_fee_amount'])) $parts[] = "Tour fee GH₵ {$old['tour_fee_amount']} -> GH₵ {$changes['tour_fee_amount']}";
        foreach ($label as $k => $l) if (isset($changes[$k])) $parts[] = "$l " . ($old[$k] === '1' ? 'on' : 'off') . ' -> ' . ($changes[$k] === '1' ? 'on' : 'off');
        if (isset($changes['tour_fee_note'])) $parts[] = 'note changed';
        if (isset($changes['pay_momo_number']) || isset($changes['pay_momo_name'])) $parts[] = 'Mobile Money details changed';
        Activity::log((int) $this->staff()->id, 'tour_fee', 'settings', null, implode('; ', $parts));
        Realtime::staff('settings', ['action' => 'updated', 'section' => 'tour_fee']);
        Realtime::public('content_updated', ['entity' => 'settings']);   // open websites reload the fee
        return response()->json(['ok' => true, 'rows' => $this->feeRows(), 'changed' => true]);
    }

    /* ---------------- Paystack connection (keys stored encrypted, never sent back) ---------------- */
    private function canPaystack(): bool
    {
        $u = $this->staff();
        return Perms::isDeveloper($u) || $u->role === 'super_admin';
    }

    /** POST api/admin/settings/paystack  {secret_key?, webhook_secret?} */
    public function paystackSave(Request $r)
    {
        if (!$this->canPaystack()) $this->fail('Only a Super Admin can change the payment keys.', 403);
        $this->throttle('paystack:' . $this->staff()->id, 10, 600, 'Too many attempts. Please wait a few minutes.');
        $key = trim((string) $r->input('secret_key'));
        $wh = trim((string) $r->input('webhook_secret'));
        if ($key === '' && $wh === '') $this->fail('Paste the secret key or the webhook signing secret.', 422);
        $save = [];
        if ($key !== '') {
            if (str_starts_with($key, 'pk_')) $this->fail('That is the public key. Paste the SECRET key: it starts with sk_live_ or sk_test_.', 422);
            if (!preg_match('/^sk_(live|test)_[A-Za-z0-9]{20,100}$/', $key)) $this->fail('A Paystack secret key starts with sk_live_ or sk_test_ followed by letters and numbers.', 422);
            $ok = TourPayments::checkKey($key);
            if ($ok === false) $this->fail('Paystack rejected this key. Copy it again from Paystack › Settings › API Keys & Webhooks.', 422);
            if ($ok === null) $this->fail('Could not reach Paystack to check the key. Check the internet connection and try again.', 422);
            $save['paystack_secret'] = \Illuminate\Support\Facades\Crypt::encryptString($key);
        }
        if ($wh !== '') {
            if (!preg_match('/^whsec_[A-Za-z0-9_\-]{16,200}$/', $wh)) $this->fail('A webhook signing secret starts with whsec_.', 422);
            $save['paystack_webhook_secret'] = \Illuminate\Support\Facades\Crypt::encryptString($wh);
        }
        Settings::set($save + ['paystack_updated_at' => now()->toDateTimeString()]);
        $st = TourPayments::status();
        Activity::log((int) $this->staff()->id, 'paystack_connect', 'settings', null,
            trim(($key !== '' ? "Secret key {$st['masked']} ({$st['mode']})" : '') . ($wh !== '' ? ' webhook secret ' . $st['webhook_masked'] : '')));
        Realtime::staff('settings', ['action' => 'updated']);
        Realtime::public('content_updated', ['entity' => 'settings']);
        return response()->json(['ok' => true, 'verified' => true, 'paystack' => $st]);
    }

    /** DELETE api/admin/settings/paystack[?what=webhook] */
    public function paystackRemove(Request $r)
    {
        if (!$this->canPaystack()) $this->fail('Only a Super Admin can change the payment keys.', 403);
        $keys = $r->query('what') === 'webhook' ? ['paystack_webhook_secret'] : ['paystack_secret', 'paystack_webhook_secret', 'paystack_updated_at'];
        DB::table('settings')->whereIn('key_name', $keys)->delete();
        Settings::set([]);
        Activity::log((int) $this->staff()->id, 'paystack_disconnect', 'settings', null, $r->query('what') === 'webhook' ? 'Webhook secret removed' : 'Keys removed');
        Realtime::staff('settings', ['action' => 'updated']);
        Realtime::public('content_updated', ['entity' => 'settings']);
        return response()->json(['ok' => true, 'paystack' => TourPayments::status()]);
    }

    public function saveSettings(Request $r)
    {
        $in = (array) $r->input('data', []);
        // An old copy of the admin page sends the booking fee / MoMo fields here: they are only saved by the
        // fee panel now, so say so instead of silently dropping a changed value.
        $cur = Settings::all();
        foreach (self::FEE_KEYS as $k) {
            if (array_key_exists($k, $in) && trim((string) $in[$k]) !== trim((string) ($cur[$k] ?? ''))
                && !($k === 'tour_fee_amount' && is_numeric($in[$k]) && (float) $in[$k] === (float) ($cur[$k] ?? 0))) {
                $this->fail('This page is out of date: reload it (Ctrl+F5). The booking fee and Mobile Money details are saved with the "Save booking fee" button.', 409);
            }
        }
        $out = [];
        foreach (self::SETTINGS as $k) {
            if (!array_key_exists($k, $in)) continue;
            $v = mb_substr(trim(strip_tags((string) $in[$k])), 0, 5000);
            if (in_array($k, ['facebook', 'instagram', 'youtube', 'tiktok', 'hero_image', 'about_image1', 'about_image2'], true) && $v !== '' && !preg_match('~^(https://|uploads/)~', $v)) {
                $this->fail("\"$k\" must be an https:// link.", 422);
            }
            if ($k === 'whatsapp') $v = preg_replace('/\D/', '', $v);
            if ($k === 'tour_blocked_days') $v = implode(',', array_unique(array_filter(explode(',', $v), fn ($d) => preg_match('/^[0-6]$/', trim($d)))));
            if ($k === 'tour_slots') {
                $slots = array_filter(array_map('trim', explode(',', $v)), fn ($s) => preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $s));
                if (!$slots) $this->fail('Add at least one tour time, like 09:00.', 422);
                sort($slots); $v = implode(',', array_unique($slots));
            }
            if ($k === 'tour_days_ahead') $v = (string) max(1, min(365, (int) $v));
            if (in_array($k, ['tour_max_per_day', 'tour_max_per_slot'], true)) $v = (string) max(0, min(\App\Support\TourCapacity::MAX, (int) $v));
            if (in_array($k, ['analytics_full_ip', 'tour_fee_enabled', 'owner_cta_enabled', 'handler_auto'], true)) $v = $v === '1' ? '1' : '0';
            if ($k === 'handler_default' && $v !== '' && !\App\Support\Handlers::candidates()->where('id', (int) $v)->exists()) $this->fail('Choose an active staff member as the fallback handler.', 422);
            $out[$k] = $v;
        }
        Settings::set($out);
        if (($out['analytics_full_ip'] ?? '1') === '0') DB::table('visitor_sessions')->whereNotNull('ip_full')->update(['ip_full' => null]);
        Activity::log((int) $this->staff()->id, 'update', 'settings');
        Realtime::staff('settings', ['action' => 'updated']);
        Realtime::public('content_updated', ['entity' => 'settings']);
        return response()->json(['ok' => true]);
    }

    /** Generic image upload for slides, team photos, page builder, logo (WebP, max 1920px). */
    public function upload(Request $r)
    {
        $this->throttle('upload:' . $this->staff()->id, 200, 3600);
        $folder = in_array($r->input('folder'), ['media', 'slides', 'team', 'pages', 'brand'], true) ? $r->input('folder') : 'media';
        $file = $r->file('photo');
        if (!$file) $this->fail('Please choose an image.', 422);
        try {
            $img = ImageStore::store($file, $folder, $folder === 'brand' ? 600 : 1920, 400);
        } catch (\RuntimeException $e) {
            $this->fail($e->getMessage(), 422);
        }
        $id = DB::table('media')->insertGetId(['kind' => 'image', 'path' => $img['path'], 'thumb' => $img['thumb'], 'folder' => $folder,
            'bytes' => (int) @filesize(public_path($img['path'])), 'width' => $img['width'], 'height' => $img['height'], 'created_by' => $this->staff()->id]);
        Realtime::staff('media', ['action' => 'created', 'id' => $id]);
        Activity::log((int) $this->staff()->id, 'upload', 'media', $id);
        return response()->json(['id' => $id, 'path' => $img['path'], 'url' => self::img($img['path']), 'thumb' => self::img($img['thumb']), 'thumb_path' => $img['thumb']]);
    }

    /** Video upload: compressed to web-friendly MP4 + WebP poster when ffmpeg is available. */
    public function uploadVideo(Request $r)
    {
        $this->throttle('vupload:' . $this->staff()->id, 30, 3600);
        $file = $r->file('video');
        if (!$file) $this->fail('Please choose a video.', 422);
        try {
            $v = \App\Support\VideoStore::store($file);
        } catch (\RuntimeException $e) {
            $this->fail($e->getMessage(), 422);
        }
        $id = DB::table('media')->insertGetId(['kind' => 'video', 'path' => $v['path'], 'thumb' => $v['poster'], 'folder' => 'videos',
            'bytes' => $v['bytes'], 'compressed' => $v['compressed'] ? 1 : 0, 'created_by' => $this->staff()->id]);
        Realtime::staff('media', ['action' => 'created', 'id' => $id]);
        Activity::log((int) $this->staff()->id, 'upload_video', 'media', $id);
        return response()->json(['id' => $id, 'path' => $v['path'], 'url' => self::img($v['path']), 'poster' => $v['poster'], 'poster_url' => self::img($v['poster']),
            'compressed' => $v['compressed'], 'bytes' => $v['bytes'], 'original_bytes' => $file->getSize()]);
    }

    /** Media library: every uploaded WebP image and video, newest first. */
    public function media(Request $r)
    {
        $kind = in_array($r->query('kind'), ['image', 'video'], true) ? $r->query('kind') : null;
        $rows = DB::table('media')->when($kind, fn ($q) => $q->where('kind', $kind))->orderByDesc('id')->limit(300)->get()
            ->map(fn ($m) => (array) $m + ['url' => self::img($m->path), 'thumb_url' => self::img($m->thumb)]);
        return response()->json(['rows' => $rows, 'ffmpeg' => (bool) \App\Support\VideoStore::ffmpeg()]);
    }

    public function mediaDelete(int $id)
    {
        if (Perms::isAgent($this->staff())) $this->fail('Agents cannot delete files.', 403);
        $m = DB::table('media')->where('id', $id)->first() ?? $this->fail('File not found.', 404);
        if ($m->kind === 'video') { \App\Support\VideoStore::delete($m->path); ImageStore::delete($m->thumb); }
        else ImageStore::delete($m->path, $m->thumb);
        DB::table('media')->where('id', $id)->delete();
        Realtime::staff('media', ['action' => 'deleted', 'id' => $id]);
        Activity::log((int) $this->staff()->id, 'delete', 'media', $id);
        return response()->json(['ok' => true]);
    }

    /* ---------- Property gallery (staff) ---------- */
    private function prop(int $id): object
    {
        return DB::table('properties')->where('id', $id)->first() ?? $this->fail('Property not found.', 404);
    }

    public function photos(int $id) { $this->prop($id); return response()->json(['images' => PropertyData::images($id)]); }
    public function photoAdd(Request $r, int $id) { $this->prop($id); $res = ListingController::addPhoto($r, $id); $this->photoEvent($id, 'photo_add'); return response()->json($res); }
    public function photoOrder(Request $r, int $id) { $this->prop($id); $res = ListingController::orderPhotos($r, $id); $this->photoEvent($id, 'photo_order'); return response()->json($res); }
    public function photoRemove(int $id, int $photo) { $this->prop($id); $res = ListingController::removePhoto($id, $photo); $this->photoEvent($id, 'photo_remove'); return response()->json($res); }
    /* ---------- Property handlers (bulk) ---------- */
    /** Properties with their handler + the staff who can handle them + each person's current load. */
    public function handlers()
    {
        if (Perms::isAgent($this->staff())) $this->fail('Only managers can assign property handlers.', 403);
        $rows = DB::table('properties as p')->leftJoin('members as m', 'm.id', '=', 'p.member_id')
            ->where(fn ($w) => $w->where('p.posted_by', 'staff')->orWhere('p.review_status', 'approved'))->where('p.status', '!=', 'hidden')
            ->select('p.id', 'p.title', 'p.location', 'p.type', 'p.status', 'p.posted_by', 'p.handler_id', 'm.name as member_name')
            ->selectSub(fn ($q) => $q->from('leads')->whereColumn('leads.property_id', 'p.id')->whereNull('assigned_to')->whereIn('status', ['new', 'contacted', 'viewing'])->selectRaw('COUNT(*)'), 'open_leads')
            ->orderByRaw('p.handler_id IS NOT NULL')->orderByDesc('p.id')->get();
        $load = DB::table('properties')->whereNotNull('handler_id')->where('status', '!=', 'hidden')->selectRaw('handler_id, COUNT(*) n')->groupBy('handler_id')->pluck('n', 'handler_id');
        $staff = \App\Support\Handlers::candidates()->orderByRaw("role = 'agent' DESC")->orderBy('name')->get(['id', 'name', 'role'])
            ->map(fn ($s) => [...(array) $s, 'load' => (int) ($load[$s->id] ?? 0)]);
        return response()->json(['rows' => $rows, 'staff' => $staff, 'auto' => Settings::get('handler_auto', '1') === '1', 'suggested' => \App\Support\Handlers::pick()]);
    }

    /** POST {rows: [{id, handler_id}]} or {auto: true} (every property without a handler). */
    public function saveHandlers(Request $r)
    {
        $u = $this->staff();
        if (Perms::isAgent($u)) $this->fail('Only managers can assign property handlers.', 403);
        $this->throttle('handlers:' . $u->id, 30, 600);
        $done = 0; $moved = 0;
        if ($r->boolean('auto')) {
            $ids = DB::table('properties')->whereNull('handler_id')->where('status', '!=', 'hidden')
                ->where(fn ($w) => $w->where('posted_by', 'staff')->orWhere('review_status', 'approved'))->pluck('id');
            foreach ($ids as $pid) {
                $h = \App\Support\Handlers::pick();   // re-picked each time, so the load spreads across agents
                if (!$h) $this->fail('There is nobody to assign: add agents in Users & Roles, or choose a fallback person in Site Settings.', 422);
                $moved += \App\Support\Handlers::assign((int) $pid, $h, true); $done++;
            }
        } else {
            $valid = \App\Support\Handlers::candidates()->pluck('id')->map(fn ($x) => (int) $x)->all();
            foreach (array_slice((array) $r->input('rows', []), 0, 500) as $row) {
                $pid = (int) ($row['id'] ?? 0);
                $hid = ($row['handler_id'] ?? '') === '' || $row['handler_id'] === null ? null : (int) $row['handler_id'];
                if (!$pid || ($hid !== null && !in_array($hid, $valid, true))) continue;
                $before = DB::table('properties')->where('id', $pid)->value('handler_id');
                if ((int) $before === (int) $hid) continue;
                $moved += \App\Support\Handlers::assign($pid, $hid); $done++;
            }
        }
        if ($done) Activity::log((int) $u->id, 'handlers', 'properties', $done);
        return response()->json(['ok' => true, 'updated' => $done, 'moved' => $moved]);
    }

    /** "Make video from photos": build the photo video now (ffmpeg). */
    public function slideshow(int $id)
    {
        $this->prop($id);
        $this->throttle('slideshow:' . $this->staff()->id, 30, 3600);
        try { $v = \App\Support\Slideshow::make($id); }
        catch (\RuntimeException $e) { $this->fail($e->getMessage(), 422); }
        Activity::log((int) $this->staff()->id, 'slideshow', 'properties', $id);
        return response()->json(['ok' => true, 'video' => $v['path'], 'url' => self::img($v['path']), 'seconds' => $v['seconds'], 'photos' => $v['photos']]);
    }

    private function photoEvent(int $id, string $action = 'photos'): void
    {
        Activity::log((int) $this->staff()->id, $action, 'properties', $id);
        Realtime::staff('properties', ['action' => 'photos', 'id' => $id]);
        Realtime::public('content_updated', ['entity' => 'properties', 'id' => $id]);
    }

    /* ---------- Listings for review ---------- */
    public function review(Request $r)
    {
        $status = in_array($r->query('status'), ['pending', 'changes_requested', 'rejected', 'approved'], true) ? $r->query('status') : 'pending';
        $rows = DB::table('properties as p')->join('members as m', 'm.id', '=', 'p.member_id')->where('p.posted_by', 'member')->where('p.review_status', $status)
            ->select('p.*', 'm.name as member_name', 'm.email as member_email', 'm.phone as member_phone', 'm.type as member_type', 'm.verified as member_verified')
            ->orderBy('p.submitted_at')->limit(200)->get();
        $rows = PropertyData::withCovers($rows);
        foreach ($rows as &$p) { $p['images'] = PropertyData::images($p['id']); $p['features'] = PropertyData::features($p['features']); }
        return response()->json(['rows' => $rows, 'counts' => DB::table('properties')->where('posted_by', 'member')
            ->selectRaw('review_status, COUNT(*) n')->groupBy('review_status')->pluck('n', 'review_status')]);
    }

    public function decide(Request $r, int $id)
    {
        $p = DB::table('properties')->where('id', $id)->where('posted_by', 'member')->first() ?? $this->fail('Listing not found.', 404);
        $action = $r->input('action');
        $reason = mb_substr(trim(strip_tags((string) $r->input('reason'))), 0, 2000);
        $map = ['approve' => 'approved', 'reject' => 'rejected', 'changes' => 'changes_requested'];
        if (!isset($map[$action])) $this->fail('Unknown action.', 422);
        if ($action !== 'approve' && $reason === '') $this->fail('Please give a reason so the member knows what to fix.', 422);
        DB::table('properties')->where('id', $id)->update(['review_status' => $map[$action], 'review_reason' => $action === 'approve' ? null : $reason,
            'updated_by' => $this->staff()->id, 'featured' => $action === 'approve' ? (int) $r->boolean('featured') : 0]);
        Activity::log((int) $this->staff()->id, $map[$action], 'listing', $id);
        // Approved: turn the listing's photos into a video straight away (if ffmpeg is installed)
        if ($action === 'approve') {
            $fresh = DB::table('properties')->where('id', $id)->first();
            if ($fresh && \App\Support\Slideshow::stale($fresh)) { try { \App\Support\Slideshow::make($id); } catch (\Throwable $e) { /* made later by lh:slideshows */ } }
        }

        $msg = ['approved' => 'is now live on the website', 'rejected' => 'was not approved', 'changes_requested' => 'needs some changes'][$map[$action]];
        Realtime::member((int) $p->member_id, 'listing', ['id' => $id, 'review_status' => $map[$action], 'reason' => $reason ?: null, 'toast' => "Your listing \"{$p->title}\" $msg"]);
        if ($action === 'approve') \App\Support\Handlers::auto($id);   // a handler for its enquiries, tours and the owner
        Realtime::staff('review', ['action' => $map[$action], 'id' => $id]);
        Realtime::staff('properties', ['action' => 'updated', 'id' => $id]);
        Realtime::public('property_status', ['id' => $id, 'status' => $action === 'approve' ? $p->status : 'hidden']);
        Realtime::public('content_updated', ['entity' => 'properties', 'id' => $id]);
        return response()->json(['ok' => true]);
    }
}
