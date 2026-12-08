<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Controllers\LeadController;
use App\Http\Controllers\Member\ListingController;
use App\Support\Activity;
use App\Support\Handlers;
use App\Support\Html;
use App\Support\ImageStore;
use App\Support\Perms;
use App\Support\PropertyData;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Admin list / save / delete for every simple section (whitelisted tables and columns).
 *   GET    api/admin/e/{entity}
 *   POST   api/admin/e/{entity}          {data:{...}}  (id present = update)
 *   DELETE api/admin/e/{entity}/{id}
 * Section permission is checked by the route; agent limits are enforced here.
 */
class CrudController extends Controller
{
    public const ENTITIES = [
        'properties'   => 'properties',
        'leads'        => 'leads',
        'tours'        => 'tour_bookings',
        'members'      => 'members',
        'users'        => 'users',
        'slides'       => 'slides',
        'developments' => 'developments',
        'services'     => 'services',
        'team'         => 'team',
        'values'       => 'company_values',
        'methods'      => 'methods',
    ];
    /** Content shown on the website: changes are pushed to open pages. */
    private const PUBLIC_CONTENT = ['properties', 'slides', 'developments', 'services', 'team', 'values', 'methods'];
    public const LEAD_STATUS = ['new', 'contacted', 'viewing', 'closed', 'lost'];
    public const TOUR_STATUS = ['requested', 'confirmed', 'completed', 'cancelled', 'no_show'];
    /** Handler chosen in the Properties form (applied after the save). */
    private ?array $handlerChange = null;
    public const PAY_STATUS = ['not_required', 'unpaid', 'pending', 'paid', 'failed', 'refunded', 'waived'];

    /** Table name for the section + permission check (section names = entity names). */
    private function table(string $entity): string
    {
        $table = self::ENTITIES[$entity] ?? $this->fail('Unknown section.', 404);
        if (!Perms::can($this->staff(), $entity)) $this->fail('You do not have permission for this section.', 403);
        return $table;
    }

    /**
     * Owners' phone numbers and emails: agents see them only for properties they handle
     * (managers and admins see all). Stops a dishonest agent from collecting every owner's contacts.
     */
    private function hideOwners($rows, $user, array $fields, string $handlerCol)
    {
        if (!Perms::isAgent($user)) return $rows;
        return $rows->map(function ($row) use ($user, $fields, $handlerCol) {
            if ((int) ($row->$handlerCol ?? 0) !== (int) $user->id) foreach ($fields as $f) if (!empty($row->$f)) $row->$f = null;
            return $row;
        });
    }

    /* ---------------- List ---------------- */
    public function index(Request $r, string $entity)
    {
        $this->table($entity);
        $u = $this->staff();
        $agent = Perms::isAgent($u);
        switch ($entity) {
            case 'leads':
                $q = DB::table('leads as l')->leftJoin('users as u', 'u.id', '=', 'l.assigned_to')
                    ->leftJoin('properties as p', 'p.id', '=', 'l.property_id')->leftJoin('members as m', fn ($j) => $j->on('m.id', '=', 'p.member_id')->where('p.posted_by', '=', 'member'))
                    ->select('l.*', 'u.name as assigned_name', 'm.name as owner_name', 'm.phone as owner_phone', 'p.handler_id as property_handler_id');
                if ($agent) $q->where(fn ($w) => $w->whereNull('l.assigned_to')->orWhere('l.assigned_to', $u->id));
                return response()->json(['rows' => $this->hideOwners($q->orderByDesc('l.id')->limit(1000)->get(), $u, ['owner_phone'], 'property_handler_id')]);
            case 'tours':
                $q = DB::table('tour_bookings as t')->leftJoin('users as u', 'u.id', '=', 't.assigned_to')
                    ->leftJoin('properties as p', 'p.id', '=', 't.property_id')->leftJoin('members as m', fn ($j) => $j->on('m.id', '=', 'p.member_id')->where('p.posted_by', '=', 'member'))
                    ->select('t.*', 'u.name as assigned_name', 'm.name as owner_name', 'm.phone as owner_phone', 'p.handler_id as property_handler_id');
                if ($agent) $q->where('t.assigned_to', $u->id);
                if ($r->filled('from') && $r->filled('to')) $q->whereBetween('t.tour_date', [$r->query('from'), $r->query('to')]);
                return response()->json(['rows' => $this->hideOwners($q->orderByDesc('t.tour_date')->orderBy('t.time_slot')->limit(1000)->get(), $u, ['owner_phone'], 'property_handler_id')]);
            case 'properties':
                $rows = DB::table('properties as p')->leftJoin('members as m', 'm.id', '=', 'p.member_id')->leftJoin('users as h', 'h.id', '=', 'p.handler_id')
                    ->where(fn ($w) => $w->where('p.posted_by', 'staff')->orWhere('p.review_status', '!=', 'draft'))
                    // Owner contact is for staff only: Leonards Homes contacts the owner, buyers never do
                    ->select('p.*', 'm.name as member_name', 'm.phone as member_phone', 'm.email as member_email', 'h.name as handler_name')->orderByDesc('p.id')->limit(1000)->get();
                $rows = PropertyData::withCovers($this->hideOwners($rows, $u, ['member_phone', 'member_email'], 'handler_id'));
                foreach ($rows as &$p) $p['features'] = implode("\n", PropertyData::features($p['features']));
                return response()->json(['rows' => $rows]);
            case 'members':
                return response()->json(['rows' => DB::table('members as m')->select('m.id', 'm.name', 'm.phone', 'm.email', 'm.type', 'm.verified', 'm.active', 'm.created_at', 'm.last_login_at')
                    ->selectSub(fn ($q) => $q->from('properties')->whereColumn('properties.member_id', 'm.id')->selectRaw('COUNT(*)'), 'listings')
                    ->orderByDesc('m.id')->get()]);
            case 'users':
                return response()->json(['rows' => DB::table('users')->select('id', 'name', 'email', 'role', 'active', 'created_at')
                    ->when(!Perms::isDeveloper($u), fn ($q) => $q->where('role', '!=', 'developer'))->orderByDesc('id')->get()]);
            default:
                $rows = DB::table($this->table($entity))->orderBy('sort_order')->orderBy('id')->get();
                return response()->json(['rows' => $rows]);
        }
    }

    /* ---------------- Clean input per section ---------------- */
    private function clean(string $entity, array $in, ?object $old): array
    {
        $t = fn ($k, $n = 200) => array_key_exists($k, $in) ? mb_substr(trim(strip_tags((string) $in[$k])), 0, $n) : null;
        $set = function (array &$out, string $k, $v) use ($in) { if (array_key_exists($k, $in)) $out[$k] = $v; };
        $flag = fn ($k) => !empty($in[$k]) && $in[$k] !== '0' ? 1 : 0;
        $out = [];
        switch ($entity) {
            case 'properties':
                $out = ListingController::fields($in);
                $set($out, 'status', in_array($in['status'] ?? '', PropertyData::STATUSES, true) ? $in['status'] : 'available');
                $set($out, 'featured', $flag('featured'));
                $set($out, 'image', Html::image($in['image'] ?? '') ?: null);
                if (array_key_exists('handler_id', $in) && (int) $in['handler_id'] !== (int) ($old->handler_id ?? 0)) {
                    if (Perms::isAgent($this->staff())) $this->fail('Only managers can choose who handles a property.', 403);
                    $this->handlerChange = ['id' => $this->assignee($in['handler_id'])];   // applied after saving (Handlers::assign)
                }
                // Website visibility for owner listings (approve straight from Properties)
                if (array_key_exists('review_status', $in) && $old && $old->posted_by === 'member' && $in['review_status'] !== $old->review_status) {
                    if (!in_array($in['review_status'], ['approved', 'pending', 'changes_requested', 'rejected'], true)) $this->fail('Unknown review status.', 422);
                    if (!Perms::can($this->staff(), 'review')) $this->fail('You do not have permission to approve listings.', 403);
                    $out['review_status'] = $in['review_status'];
                    if ($in['review_status'] === 'approved') $out['review_reason'] = null;
                }
                if (!$old && empty($out['title'])) $this->fail('Please enter a title.', 422);
                break;
            case 'leads':
                foreach (['name' => 120, 'phone' => 30, 'email' => 150, 'property' => 200] as $k => $n) $set($out, $k, $t($k, $n) ?: null);
                $set($out, 'message', $t('message', 2000) ?: null);
                $set($out, 'interest', in_array($in['interest'] ?? '', LeadController::INTERESTS, true) ? $in['interest'] : 'Buying');
                if (isset($out['interest']) && !($old && $old->lead_type === 'owner' && $old->details)) {
                    $out['lead_type'] = in_array($out['interest'], ['Listing my property', 'Property management'], true) ? 'owner' : 'buyer';
                }
                $set($out, 'status', in_array($in['status'] ?? '', self::LEAD_STATUS, true) ? $in['status'] : 'new');
                $set($out, 'assigned_to', $this->assignee($in['assigned_to'] ?? null));
                if (!$old && (empty($out['name']) || empty($out['phone']))) $this->fail('Name and phone are required.', 422);
                break;
            case 'tours':
                foreach (['name' => 120, 'phone' => 30, 'email' => 150, 'property_title' => 200, 'time_slot' => 20] as $k => $n) $set($out, $k, $t($k, $n) ?: null);
                $set($out, 'note', $t('note', 1000) ?: null);
                $set($out, 'status', in_array($in['status'] ?? '', self::TOUR_STATUS, true) ? $in['status'] : 'requested');
                $set($out, 'tour_type', ($in['tour_type'] ?? '') === 'video' ? 'video' : 'in_person');
                // Booking fee changes need a note and are logged: Tour Bookings › Payment (api/admin/tours/{id}/payment)
                if (array_key_exists('payment_status', $in) && (!$old || $in['payment_status'] !== $old->payment_status)) {
                    $this->fail('Use the Payment button to change the booking fee status (a note is required).', 422);
                }
                if (array_key_exists('tour_date', $in)) {
                    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $in['tour_date'])) $this->fail('Invalid tour date.', 422);
                    $out['tour_date'] = $in['tour_date'];
                }
                $set($out, 'assigned_to', $this->assignee($in['assigned_to'] ?? null));
                if (!$old && (empty($out['name']) || empty($out['phone']) || empty($out['tour_date']) || empty($out['time_slot']))) $this->fail('Name, phone, date and time are required.', 422);
                break;
            case 'members':
                foreach (['name' => 120, 'phone' => 30] as $k => $n) $set($out, $k, $t($k, $n));
                $set($out, 'type', in_array($in['type'] ?? '', ['owner', 'agent', 'developer', 'buyer'], true) ? $in['type'] : 'owner');
                $set($out, 'verified', $flag('verified'));
                $set($out, 'active', $flag('active'));
                if (!$old) $this->fail('Members create their own accounts on the website.', 422);
                break;
            case 'users':
                $set($out, 'name', $t('name', 120));
                if (array_key_exists('email', $in)) {
                    $e = strtolower(trim((string) $in['email']));
                    if (!filter_var($e, FILTER_VALIDATE_EMAIL)) $this->fail('Please enter a valid email.', 422);
                    if (DB::table('users')->where('email', $e)->where('id', '!=', $old->id ?? 0)->exists()) $this->fail('Another user already has this email.', 422);
                    $out['email'] = $e;
                }
                $me = $this->staff();
                if (array_key_exists('role', $in)) {
                    // Only a developer can give the developer role; only a Super Admin or developer can create Super Admins
                    $allowed = array_keys(Perms::ROLES);
                    if (Perms::isDeveloper($me)) $allowed[] = 'developer';
                    elseif ($me->role !== 'super_admin') $allowed = array_diff($allowed, ['super_admin']);
                    if (!in_array($in['role'], $allowed, true)) $this->fail('You cannot give that role.', 403);
                    $out['role'] = $in['role'];
                }
                $set($out, 'active', $flag('active'));
                if ($old && (int) $old->id === (int) $me->id && (($out['active'] ?? 1) === 0 || ($out['role'] ?? $old->role) !== $old->role)) {
                    $this->fail('You cannot deactivate or change the role of your own account.', 422);
                }
                if (!$old && (empty($out['name']) || empty($out['email']))) $this->fail('Name and email are required.', 422);
                break;
            case 'slides':
                $set($out, 'title', $t('title', 200));
                $set($out, 'subtitle', $t('subtitle', 600) ?: null);
                $set($out, 'image', Html::image($in['image'] ?? ''));
                $set($out, 'button_label', $t('button_label', 60) ?: null);
                $set($out, 'button_url', Html::url($in['button_url'] ?? '') ?: null);
                $set($out, 'sort_order', (int) ($in['sort_order'] ?? 0));
                $set($out, 'active', $flag('active'));
                if (!$old && (empty($out['title']) || empty($out['image']))) $this->fail('A slide needs a title and an image.', 422);
                break;
            case 'developments':
                $set($out, 'name', $t('name', 200)); $set($out, 'category', $t('category', 80));
                $set($out, 'image', Html::image($in['image'] ?? '')); $set($out, 'sort_order', (int) ($in['sort_order'] ?? 0)); $set($out, 'active', $flag('active'));
                break;
            case 'services':
                $set($out, 'title', $t('title', 120)); $set($out, 'description', $t('description', 1000));
                $set($out, 'icon', in_array($in['icon'] ?? '', ['home', 'build', 'map', 'key', 'tool', 'city'], true) ? $in['icon'] : 'home');
                $set($out, 'sort_order', (int) ($in['sort_order'] ?? 0)); $set($out, 'active', $flag('active'));
                break;
            case 'team':
                $set($out, 'name', $t('name', 120)); $set($out, 'role', $t('role', 120)); $set($out, 'bio', $t('bio', 1000));
                $set($out, 'photo', Html::image($in['photo'] ?? '')); $set($out, 'sort_order', (int) ($in['sort_order'] ?? 0)); $set($out, 'active', $flag('active'));
                break;
            case 'values':
                $set($out, 'title', $t('title', 120)); $set($out, 'description', $t('description', 1000)); $set($out, 'sort_order', (int) ($in['sort_order'] ?? 0));
                break;
            case 'methods':
                $set($out, 'title', $t('title', 120)); $set($out, 'description', $t('description', 1000));
                $set($out, 'image', Html::image($in['image'] ?? '')); $set($out, 'sort_order', (int) ($in['sort_order'] ?? 0));
                break;
        }
        foreach (['title', 'name'] as $req) {
            if (array_key_exists($req, $out) && ($out[$req] === '' || $out[$req] === null)) $this->fail('Please fill in the ' . $req . '.', 422);
        }
        return $out;
    }

    private function assignee($v): ?int
    {
        $id = (int) $v;
        if (!$id) return null;
        if (!DB::table('users')->where('id', $id)->where('active', 1)->exists()) $this->fail('That staff member does not exist.', 422);
        return $id;
    }

    /* ---------------- Save ---------------- */
    public function save(Request $r, string $entity)
    {
        $table = $this->table($entity);
        $u = $this->staff();
        $agent = Perms::isAgent($u);
        $in = (array) $r->input('data', []);
        $id = (int) ($in['id'] ?? 0);
        $old = $id ? DB::table($table)->where('id', $id)->first() : null;
        if ($id && !$old) $this->fail('Record not found.', 404);
        if ($entity === 'users' && $old && $old->role === 'developer' && !Perms::isDeveloper($u)) $this->fail('Record not found.', 404);

        // Agents: only their own (or unassigned) leads, only their own tours; can't reassign to others
        if ($agent && in_array($entity, ['leads', 'tours'], true)) {
            if ($old && $old->assigned_to !== null && (int) $old->assigned_to !== (int) $u->id) $this->fail('This record is assigned to someone else.', 403);
            if ($old && $entity === 'tours' && (int) $old->assigned_to !== (int) $u->id) $this->fail('Agents can only update tours assigned to them.', 403);
            if (array_key_exists('assigned_to', $in) && $in['assigned_to'] && (int) $in['assigned_to'] !== (int) $u->id) $this->fail('Agents can only assign records to themselves.', 403);
        }
        if ($entity === 'users' && !Perms::can($u, 'users')) $this->fail('Only a Super Admin can manage users.', 403);

        $data = $this->clean($entity, $in, $old);
        if (!$data && !$this->handlerChange) $this->fail('Nothing to save.', 422);

        $temp = null;
        if ($old) {
            if ($entity === 'properties') $data['updated_by'] = $u->id;
            if ($data) DB::table($table)->where('id', $id)->update($data);
            Activity::log((int) $u->id, 'update', $entity, $id);
        } else {
            if ($entity === 'users') { $temp = bin2hex(random_bytes(6)); $data['password_hash'] = Hash::make($temp); }
            if ($entity === 'properties') $data += ['posted_by' => 'staff', 'created_by' => $u->id, 'review_status' => 'approved', 'created_at' => now()];
            if (in_array($entity, ['leads', 'tours'], true)) $data += ['created_at' => now(), 'source' => 'admin'];
            if ($entity === 'tours') unset($data['source']);
            $id = DB::table($table)->insertGetId($data);
            Activity::log((int) $u->id, 'create', $entity, $id);
        }

        // Property handler: chosen in the form, or picked automatically for new / newly approved properties
        if ($entity === 'properties') {
            if ($this->handlerChange) {
                $moved = Handlers::assign($id, $this->handlerChange['id']);
                Activity::log((int) $u->id, 'handler', 'properties', $id);
            } elseif (!$old || ($old->review_status !== 'approved' && ($data['review_status'] ?? null) === 'approved')) {
                Handlers::auto($id);
            }
        }

        $row = DB::table($table)->where('id', $id)->first();
        if ($entity === 'users') unset($row->password_hash);
        if ($entity === 'members') unset($row->password_hash);
        $this->announce($entity, $old ? 'updated' : 'created', $row, $old);

        return response()->json(['ok' => true, 'id' => $id, 'row' => $row] + ($temp ? ['temp_password' => $temp] : []));
    }

    /** Push the change to everyone who should see it. */
    private function announce(string $entity, string $action, object $row, ?object $old): void
    {
        $payload = ['action' => $action, 'id' => (int) $row->id, 'row' => $row];
        if (in_array($entity, ['leads', 'tours'], true)) {
            $payload['assigned_to'] = $row->assigned_to;
            if ($old && $row->assigned_to && (int) $row->assigned_to !== (int) $old->assigned_to) {
                $who = $entity === 'tours' ? "Tour #{$row->id} ({$row->tour_date} {$row->time_slot})" : "Lead from {$row->name}";
                Realtime::publish($entity, ['action' => 'assigned', 'id' => (int) $row->id, 'row' => $row, 'assigned_to' => $row->assigned_to,
                    'toast' => "$who was assigned to you"], 'user', $row->assigned_to);
            }
        }
        Realtime::staff($entity, $payload);

        // The customer's own account (if they booked while signed in) hears about status changes
        if ($entity === 'tours' && ($row->booked_by ?? null) && $old && $old->status !== $row->status) {
            $msg = ['confirmed' => 'is confirmed for ' . LeadController::when($row), 'cancelled' => 'was cancelled. Please contact us to book another time',
                'completed' => 'is marked as done. Thank you for visiting', 'no_show' => 'was missed. Contact us to book another time'][$row->status] ?? null;
            if ($msg) Realtime::member((int) $row->booked_by, 'tours', ['action' => 'status', 'id' => (int) $row->id, 'toast' => "Your tour of {$row->property_title} $msg."]);
        }
        // Owners only hear that a viewing took place (no buyer details): the sales team handles the rest
        if ($entity === 'tours' && $row->member_id && $old && $old->status !== $row->status && $row->status === 'completed') {
            Realtime::member((int) $row->member_id, 'inbox', ['kind' => 'interest', 'toast' => "A viewing of {$row->property_title} took place. Our sales team will update you."]);
        }
        if ($entity === 'properties') {
            if (!$old || $old->status !== $row->status) Realtime::public('property_status', ['id' => (int) $row->id, 'status' => $row->status]);
            if ($old && $old->review_status !== $row->review_status) {
                // Approved / un-approved from the Properties screen: same effects as Listings for Review
                $live = $row->review_status === 'approved';
                Realtime::public('property_status', ['id' => (int) $row->id, 'status' => $live ? $row->status : 'hidden']);
                Realtime::staff('review', ['action' => $row->review_status, 'id' => (int) $row->id]);
                Activity::log((int) $this->staff()->id, $row->review_status, 'listing', (int) $row->id);
                if ($live && \App\Support\Slideshow::stale($row)) { try { \App\Support\Slideshow::make((int) $row->id); } catch (\Throwable $e) { /* lh:slideshows retries */ } }
                if ($row->posted_by === 'member' && $row->member_id) {
                    $msg = ['approved' => 'is now live on the website', 'pending' => 'is waiting for review', 'changes_requested' => 'needs some changes', 'rejected' => 'was not approved'][$row->review_status];
                    Realtime::member((int) $row->member_id, 'listing', ['id' => (int) $row->id, 'review_status' => $row->review_status, 'toast' => "Your listing \"{$row->title}\" $msg"]);
                }
            }
            if ($row->posted_by === 'member' && $row->member_id) {
                $p = ['id' => (int) $row->id, 'status' => $row->status];
                if ($old && $row->youtube && $row->youtube !== $old->youtube) $p['toast'] = "Leonards Homes added a YouTube video to \"{$row->title}\"";
                Realtime::member((int) $row->member_id, 'listing', $p);
            }
        }
        if (in_array($entity, self::PUBLIC_CONTENT, true)) Realtime::public('content_updated', ['entity' => $entity, 'id' => (int) $row->id]);
    }

    /* ---------------- Delete ---------------- */
    public function destroy(string $entity, int $id)
    {
        $table = $this->table($entity);
        $u = $this->staff();
        if (Perms::isAgent($u)) $this->fail('Agents cannot delete records.', 403);
        if ($entity === 'users' && $id === (int) $u->id) $this->fail('You cannot delete your own account.', 422);
        $row = DB::table($table)->where('id', $id)->first();
        if (!$row) $this->fail('Record not found.', 404);
        if ($entity === 'users' && $row->role === 'developer' && !Perms::isDeveloper($u)) $this->fail('Record not found.', 404);
        if ($entity === 'properties') {
            \App\Support\VideoStore::delete($row->video ?? null);   // the auto-made photo video
            foreach (DB::table('property_images')->where('property_id', $id)->get() as $img) ImageStore::delete($img->path, $img->thumb);
        }
        DB::table($table)->where('id', $id)->delete();
        Activity::log((int) $u->id, 'delete', $entity, $id);
        Realtime::staff($entity, ['action' => 'deleted', 'id' => $id, 'assigned_to' => $row->assigned_to ?? null]);
        if ($entity === 'properties') Realtime::public('property_status', ['id' => $id, 'status' => 'hidden']);
        if (in_array($entity, self::PUBLIC_CONTENT, true)) Realtime::public('content_updated', ['entity' => $entity, 'id' => $id]);
        return response()->json(['ok' => true]);
    }
}
