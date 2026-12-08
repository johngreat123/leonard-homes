<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\Activity;
use App\Support\Perms;
use App\Support\Realtime;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Access & Roles (developer only, route middleware staff:access).
 *  - what each role can open (permission matrix)
 *  - each user's role, personal access list, active state, password reset
 *  - assign work: move leads / tours between staff
 */
class AccessController extends Controller
{
    public function index()
    {
        $users = DB::table('users')->orderByRaw("FIELD(role,'developer','super_admin','manager','marketing','agent')")->orderBy('name')
            ->get(['id', 'name', 'email', 'role', 'sections', 'active', 'created_at'])
            ->map(function ($u) {
                $u->sections = json_decode((string) $u->sections, true);
                $u->open_leads = DB::table('leads')->where('assigned_to', $u->id)->whereNotIn('status', ['closed', 'lost'])->count();
                $u->open_tours = DB::table('tour_bookings')->where('assigned_to', $u->id)->whereIn('status', ['requested', 'confirmed'])->count();
                return $u;
            });
        return response()->json([
            'sections' => Perms::SECTIONS, 'defaults' => Perms::ROLES, 'roles' => Perms::roles(), 'editable' => Perms::EDITABLE_ROLES,
            'users' => $users,
            'unassigned' => ['leads' => DB::table('leads')->whereNull('assigned_to')->whereNotIn('status', ['closed', 'lost'])->count(),
                             'tours' => DB::table('tour_bookings')->whereNull('assigned_to')->whereIn('status', ['requested', 'confirmed'])->count()],
        ]);
    }

    /** Save the permission matrix (or reset it to the defaults). */
    public function saveRoles(Request $r)
    {
        if ($r->boolean('reset')) {
            Settings::set(['role_permissions' => '']);
        } else {
            $in = (array) $r->input('roles', []);
            $out = [];
            foreach (Perms::EDITABLE_ROLES as $role) {
                $out[$role] = array_values(array_intersect(Perms::SECTIONS, array_map('strval', (array) ($in[$role] ?? []))));
                if (!in_array('dashboard', $out[$role], true)) array_unshift($out[$role], 'dashboard');
            }
            Settings::set(['role_permissions' => json_encode($out)]);
        }
        Activity::log((int) $this->staff()->id, 'update', 'role_permissions');
        Realtime::staff('access', ['action' => 'roles']);
        return response()->json(['ok' => true, 'roles' => Perms::roles()]);
    }

    public function saveUser(Request $r, int $id)
    {
        $me = $this->staff();
        $u = DB::table('users')->where('id', $id)->first() ?? $this->fail('User not found.', 404);
        $out = [];
        if ($r->has('role')) {
            $role = (string) $r->input('role');
            if (!in_array($role, ['developer', 'super_admin', 'manager', 'agent', 'marketing'], true)) $this->fail('Unknown role.', 422);
            if ($id === (int) $me->id && $role !== 'developer') $this->fail('You cannot change your own role here.', 422);
            $out['role'] = $role;
        }
        if ($r->has('sections')) {
            $s = $r->input('sections');
            $out['sections'] = $s === null ? null : json_encode(array_values(array_intersect(Perms::SECTIONS, array_map('strval', (array) $s))));
        }
        if ($r->has('active')) {
            if ($id === (int) $me->id && !$r->boolean('active')) $this->fail('You cannot deactivate your own account.', 422);
            $out['active'] = $r->boolean('active') ? 1 : 0;
        }
        if (!$out) $this->fail('Nothing to save.', 422);
        DB::table('users')->where('id', $id)->update($out);
        Activity::log((int) $me->id, 'access', 'users', $id);
        Realtime::publish('access', ['action' => 'user', 'toast' => 'Your access to the dashboard was updated'], 'user', $id);
        Realtime::staff('users', ['action' => 'updated', 'id' => $id]);
        return response()->json(['ok' => true]);
    }

    public function resetPassword(int $id)
    {
        $u = DB::table('users')->where('id', $id)->first() ?? $this->fail('User not found.', 404);
        $temp = bin2hex(random_bytes(6));
        DB::table('users')->where('id', $id)->update(['password_hash' => Hash::make($temp)]);
        Activity::log((int) $this->staff()->id, 'password_reset', 'users', $id);
        return response()->json(['ok' => true, 'temp_password' => $temp, 'name' => $u->name]);
    }

    /** Move open leads and/or tours from one staff member (or "unassigned") to another. */
    public function reassign(Request $r)
    {
        $from = $r->input('from');
        $to = (int) $r->input('to');
        $what = in_array($r->input('what'), ['leads', 'tours', 'both'], true) ? $r->input('what') : 'both';
        if (!$to || !DB::table('users')->where('id', $to)->where('active', 1)->exists()) $this->fail('Choose an active staff member to assign to.', 422);
        if ((string) $from === (string) $to) $this->fail('Choose two different people.', 422);
        $moved = ['leads' => 0, 'tours' => 0];
        $scope = fn ($q) => $from === 'unassigned' ? $q->whereNull('assigned_to') : $q->where('assigned_to', (int) $from);
        if ($what !== 'tours') $moved['leads'] = $scope(DB::table('leads'))->whereNotIn('status', ['closed', 'lost'])->update(['assigned_to' => $to]);
        if ($what !== 'leads') $moved['tours'] = $scope(DB::table('tour_bookings'))->whereIn('status', ['requested', 'confirmed'])->update(['assigned_to' => $to]);
        Activity::log((int) $this->staff()->id, 'reassign', 'work', $to);
        if ($moved['leads'] + $moved['tours'] > 0) {
            Realtime::publish('leads', ['action' => 'assigned', 'id' => 0, 'assigned_to' => $to,
                'toast' => "{$moved['leads']} lead(s) and {$moved['tours']} tour(s) were assigned to you"], 'user', $to);
            Realtime::staff('leads', ['action' => 'updated', 'id' => 0, 'assigned_to' => $to]);
            Realtime::staff('tours', ['action' => 'updated', 'id' => 0, 'assigned_to' => $to]);
        }
        return response()->json(['ok' => true, 'moved' => $moved]);
    }
}
