<?php

namespace App\Http\Controllers\Member;

use App\Http\Controllers\Controller;
use App\Support\Notify;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Member notifications (only the signed-in member's own rows).
 *   GET  api/account/notifications?filter=unread|all&kind=&q=&before=
 *   GET  api/account/notifications/count
 *   POST api/account/notifications/{id}/read
 *   POST api/account/notifications/read-all
 */
class NotificationController extends Controller
{
    private function mine()
    {
        return DB::table('notifications')->where('member_id', $this->member()->id);
    }

    public function index(Request $r)
    {
        Notify::dispatchSoon();
        $q = $this->mine();
        if ($r->query('filter') === 'unread') $q->whereNull('read_at');
        if (in_array($r->query('kind'), Notify::KINDS, true)) $q->where('kind', $r->query('kind'));
        if ($s = trim((string) $r->query('q'))) {
            $like = '%' . addcslashes(mb_substr($s, 0, 80), '%_\\') . '%';
            $q->where(fn ($w) => $w->where('title', 'like', $like)->orWhere('body', 'like', $like));
        }
        if ($before = (int) $r->query('before')) $q->where('id', '<', $before);
        $limit = min(50, max(5, (int) $r->query('limit', 20)));
        $rows = $q->orderByDesc('id')->limit($limit + 1)->get(['id', 'kind', 'title', 'body', 'url', 'read_at', 'created_at']);
        return response()->json([
            'rows' => $rows->take($limit)->map(fn ($n) => [...(array) $n, 'id' => (int) $n->id, 'read' => $n->read_at !== null])->values(),
            'has_more' => $rows->count() > $limit,
            'unread' => $this->mine()->whereNull('read_at')->count(),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function count()
    {
        Notify::dispatchSoon();
        return response()->json(['unread' => $this->mine()->whereNull('read_at')->count()])->header('Cache-Control', 'private, no-store');
    }

    public function read(int $id)
    {
        $this->mine()->where('id', $id)->whereNull('read_at')->update(['read_at' => now()]);
        return response()->json(['ok' => true, 'unread' => $this->mine()->whereNull('read_at')->count()]);
    }

    public function readAll()
    {
        $n = $this->mine()->whereNull('read_at')->update(['read_at' => now()]);
        return response()->json(['ok' => true, 'marked' => $n, 'unread' => 0]);
    }
}
