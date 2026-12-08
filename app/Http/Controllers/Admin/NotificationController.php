<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\Activity;
use App\Support\Html;
use App\Support\Notify;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Admin › Notifications (section "notifications").
 *   GET    api/admin/notifications                 campaigns + delivery/read stats
 *   POST   api/admin/notifications                 create / update  {mode: draft|now|schedule}
 *   POST   api/admin/notifications/preview         how many members an audience reaches
 *   GET    api/admin/notifications/members?q=      member picker
 *   GET    api/admin/notifications/log             every saved notification (automatic + sent)
 *   POST   api/admin/notifications/{id}/send       send a draft / scheduled one now
 *   POST   api/admin/notifications/{id}/cancel     cancel a scheduled one
 *   DELETE api/admin/notifications/{id}            delete (sent ones are removed from members' lists too)
 */
class NotificationController extends Controller
{
    public function index()
    {
        Notify::dispatchSoon();
        $rows = DB::table('notification_campaigns as c')->leftJoin('users as u', 'u.id', '=', 'c.created_by')
            ->select('c.*', 'u.name as created_by_name')
            ->selectSub(fn ($q) => $q->from('notifications')->whereColumn('campaign_id', 'c.id')->whereNotNull('read_at')->selectRaw('COUNT(*)'), 'reads')
            ->orderByRaw("FIELD(c.status, 'sending', 'scheduled', 'draft', 'sent', 'cancelled')")->orderByDesc('c.id')->limit(500)->get()
            ->map(function ($c) {
                $c->audience_types = array_values(array_filter(explode(',', (string) $c->audience_types)));
                $c->member_ids = array_map('intval', (array) json_decode((string) $c->member_ids, true));
                $c->selected = $c->member_ids ? DB::table('members')->whereIn('id', $c->member_ids)->get(['id', 'name', 'email', 'type']) : [];
                return $c;
            });
        $totals = [
            'members' => DB::table('members')->where('active', 1)->count(),
            'sent_30' => DB::table('notifications')->whereNotNull('campaign_id')->where('created_at', '>=', now()->subDays(30))->count(),
            'read_30' => DB::table('notifications')->whereNotNull('campaign_id')->whereNotNull('read_at')->where('created_at', '>=', now()->subDays(30))->count(),
            'auto_30' => DB::table('notifications')->whereNull('campaign_id')->where('created_at', '>=', now()->subDays(30))->count(),
            'scheduled' => DB::table('notification_campaigns')->where('status', 'scheduled')->count(),
        ];
        return response()->json(['rows' => $rows, 'totals' => $totals]);
    }

    private function audience(Request $r): array
    {
        $aud = in_array($r->input('audience'), ['all', 'owners', 'buyers', 'types', 'selected'], true) ? $r->input('audience') : 'all';
        $types = array_values(array_intersect(Notify::TYPES, (array) $r->input('audience_types', [])));
        $ids = array_values(array_unique(array_filter(array_map('intval', (array) $r->input('member_ids', [])))));
        if ($aud === 'types' && !$types) $this->fail('Choose at least one member type.', 422);
        if ($aud === 'selected' && !$ids) $this->fail('Choose at least one member.', 422);
        if (count($ids) > 1000) $this->fail('Choose at most 1,000 members, or send to a group instead.', 422);
        return [$aud, $types, $ids];
    }

    public function preview(Request $r)
    {
        [$aud, $types, $ids] = $this->audience($r);
        return response()->json(['count' => Notify::audienceQuery($aud, $types, $ids)->count()]);
    }

    public function members(Request $r)
    {
        $s = trim((string) $r->query('q'));
        $q = DB::table('members')->where('active', 1);
        if ($s !== '') {
            $like = '%' . addcslashes(mb_substr($s, 0, 80), '%_\\') . '%';
            $q->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('email', 'like', $like)->orWhere('phone', 'like', $like));
        }
        return response()->json(['rows' => $q->orderBy('name')->limit(25)->get(['id', 'name', 'email', 'type'])]);
    }

    public function save(Request $r)
    {
        $u = $this->staff();
        $this->throttle('notify-save:' . $u->id, 60, 600);
        $id = (int) $r->input('id');
        $old = $id ? DB::table('notification_campaigns')->find($id) : null;
        if ($id && !$old) $this->fail('Notification not found.', 404);
        if ($old && !in_array($old->status, ['draft', 'scheduled'], true)) $this->fail('This notification was already sent. Duplicate it to send it again.', 422);

        $title = Html::text($r->input('title'), 200);
        if ($title === '') $this->fail('Please enter a title.', 422);
        $body = Html::clean((string) $r->input('body'), 20000);
        $url = Html::url($r->input('url'));
        if ($r->filled('url') && $url === '') $this->fail('The link must start with /, https:// or http://.', 422);
        $kind = in_array($r->input('kind'), ['announcement', 'promotion', 'update', 'system'], true) ? $r->input('kind') : 'announcement';
        [$aud, $types, $ids] = $this->audience($r);
        $mode = in_array($r->input('mode'), ['draft', 'now', 'schedule'], true) ? $r->input('mode') : 'draft';

        $sendAt = null;
        if ($mode === 'schedule') {
            $tz = new \DateTimeZone(config('app.timezone'));
            $dt = \DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', (string) $r->input('send_at'), $tz);
            if (!$dt) $this->fail('Please choose the date and time to send.', 422);
            if ($dt <= new \DateTimeImmutable('now', $tz)) $this->fail('The scheduled time must be in the future.', 422);
            $sendAt = $dt->format('Y-m-d H:i:s');
        }
        if ($mode !== 'draft' && !Notify::audienceQuery($aud, $types, $ids)->exists()) $this->fail('No active members match this audience yet.', 422);

        $data = ['title' => $title, 'body' => $body ?: null, 'url' => $url ?: null, 'kind' => $kind, 'audience' => $aud,
            'audience_types' => $types ? implode(',', $types) : null, 'member_ids' => $ids ? json_encode($ids) : null,
            'send_at' => $sendAt, 'status' => $mode === 'schedule' ? 'scheduled' : 'draft'];
        if ($old) DB::table('notification_campaigns')->where('id', $id)->update($data);
        else $id = (int) DB::table('notification_campaigns')->insertGetId($data + ['created_by' => $u->id, 'created_at' => now()]);
        Activity::log((int) $u->id, $mode === 'now' ? 'send' : ($mode === 'schedule' ? 'schedule' : ($old ? 'update' : 'create')), 'notifications', $id);

        $sent = $mode === 'now' ? Notify::deliver($id) : null;
        Realtime::staff('notifications', ['action' => 'saved', 'id' => $id]);
        return response()->json(['ok' => true, 'id' => $id, 'sent' => $sent]);
    }

    public function send(int $id)
    {
        $c = DB::table('notification_campaigns')->find($id) ?? $this->fail('Notification not found.', 404);
        if (!in_array($c->status, ['draft', 'scheduled'], true)) $this->fail('This notification was already sent.', 422);
        if (!Notify::audienceFor($c)->exists()) $this->fail('No active members match this audience yet.', 422);
        $n = Notify::deliver($id);
        Activity::log((int) $this->staff()->id, 'send', 'notifications', $id);
        return response()->json(['ok' => true, 'sent' => $n]);
    }

    public function cancel(int $id)
    {
        $n = DB::table('notification_campaigns')->where('id', $id)->where('status', 'scheduled')->update(['status' => 'cancelled']);
        if (!$n) $this->fail('Only scheduled notifications can be cancelled.', 422);
        Activity::log((int) $this->staff()->id, 'cancel', 'notifications', $id);
        Realtime::staff('notifications', ['action' => 'cancelled', 'id' => $id]);
        return response()->json(['ok' => true]);
    }

    public function destroy(int $id)
    {
        $c = DB::table('notification_campaigns')->find($id) ?? $this->fail('Notification not found.', 404);
        if ($c->status === 'sending') $this->fail('This notification is being sent right now.', 422);
        DB::table('notification_campaigns')->where('id', $id)->delete(); // members' copies go with it (cascade)
        Activity::log((int) $this->staff()->id, 'delete', 'notifications', $id);
        Realtime::staff('notifications', ['action' => 'deleted', 'id' => $id]);
        return response()->json(['ok' => true]);
    }

    /** Every saved notification (automatic alerts and sent messages), newest first. */
    public function log(Request $r)
    {
        $q = DB::table('notifications as n')->join('members as m', 'm.id', '=', 'n.member_id')
            ->select('n.id', 'n.kind', 'n.title', 'n.campaign_id', 'n.read_at', 'n.created_at', 'm.id as member_id', 'm.name as member_name', 'm.type as member_type');
        if (in_array($r->query('kind'), Notify::KINDS, true)) $q->where('n.kind', $r->query('kind'));
        if ($r->query('state') === 'unread') $q->whereNull('n.read_at');
        if ($r->query('state') === 'read') $q->whereNotNull('n.read_at');
        if ($s = trim((string) $r->query('q'))) {
            $like = '%' . addcslashes(mb_substr($s, 0, 80), '%_\\') . '%';
            $q->where(fn ($w) => $w->where('n.title', 'like', $like)->orWhere('m.name', 'like', $like)->orWhere('m.email', 'like', $like));
        }
        return response()->json(['rows' => $q->orderByDesc('n.id')->limit(300)->get()]);
    }
}
