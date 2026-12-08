<?php

namespace App\Http\Controllers\Admin;

use App\Console\Commands\Cleanup;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Activity;
use App\Support\LoginGuard;
use App\Support\Perms;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;

/** Staff login (admin dashboard). */
class AuthController extends Controller
{
    private function payload(User $u): array
    {
        $sections = Perms::sectionsFor($u);
        return ['user' => $u->toPublic() + ['sections' => $sections, 'developer' => Perms::isDeveloper($u)], 'sections' => $sections, 'csrf' => csrf_token()];
    }

    public function me(Request $r)
    {
        $u = $this->staff();
        if (!$u || !$u->active) return response()->json(['user' => null, 'csrf' => csrf_token(), 'needs_setup' => User::count() === 0], 401);
        $r->session()->put('staff_last', time());
        return response()->json($this->payload($u));
    }

    public function login(Request $r)
    {
        $email = strtolower(trim((string) $r->input('email')));
        if ($msg = LoginGuard::blocked('slogin', $email, $r)) $this->fail($msg, 429);
        $u = User::where('email', $email)->where('active', 1)->first();
        if (!$u || !Hash::check((string) $r->input('password'), $u->password_hash)) {
            $locked = LoginGuard::failed('slogin', $email, $r);
            if ($u) {
                Activity::log((int) $u->id, 'login_failed', 'users', (int) $u->id);
                // Someone is guessing this staff password from several places: warn the managers
                if ($locked) Realtime::staff('users', ['action' => 'login_locked', 'id' => $u->id,
                    'toast' => "Security alert: sign-in to {$u->name}'s staff account was blocked after many wrong passwords."]);
            }
            $this->fail('Wrong email or password.', 401);
        }
        LoginGuard::succeeded('slogin', $email, $r);
        Auth::guard('web')->login($u);
        $r->session()->regenerate();
        $r->session()->regenerateToken();
        $r->session()->put('staff_last', time());
        Activity::log((int) $u->id, 'login', 'users', (int) $u->id);

        // Fallback for hosts without a cron job: run the daily clean-up at most once a day on staff login
        if (!Cache::has('lh_cleanup_ran')) {
            Cache::put('lh_cleanup_ran', 1, now()->addDay());
            try { Cleanup::runAll(); } catch (\Throwable $e) { report($e); }
        }
        return response()->json($this->payload($u));
    }

    public function logout(Request $r)
    {
        Auth::guard('web')->logout();
        $r->session()->invalidate();
        $r->session()->regenerateToken();
        return response()->json(['ok' => true, 'csrf' => csrf_token()]);
    }

    /** One-time setup: create the first Super Admin while the users table is empty. */
    public function setup(Request $r)
    {
        if (User::count() > 0) $this->fail('Setup is already done.', 403);
        $this->throttle('setup:' . $r->ip(), 5, 3600);
        $d = $r->validate(['name' => ['required', 'string', 'max:120'], 'email' => ['required', 'email', 'max:150'], 'password' => ['required', 'string', 'min:10', 'max:200']]);
        $u = User::create(['name' => trim(strip_tags($d['name'])), 'email' => strtolower(trim($d['email'])), 'role' => 'super_admin',
            'password_hash' => Hash::make($d['password']), 'active' => 1]);
        return response()->json(['ok' => true, 'id' => $u->id]);
    }

    /** Any staff member can change their own password. */
    public function password(Request $r)
    {
        $u = $this->staff();
        $d = $r->validate(['current_password' => ['required', 'string'], 'new_password' => ['required', 'string', 'min:10', 'max:200']]);
        if (!Hash::check($d['current_password'], $u->password_hash)) $this->fail('Your current password is not correct.', 422);
        $u->forceFill(['password_hash' => Hash::make($d['new_password'])])->save();
        $r->session()->regenerate();
        Activity::log((int) $u->id, 'password', 'users', (int) $u->id);
        return response()->json(['ok' => true, 'csrf' => csrf_token()]);
    }
}
