<?php

namespace App\Http\Controllers\Member;

use App\Http\Controllers\Controller;
use App\Models\Member;
use App\Support\Captcha;
use App\Support\LoginGuard;
use App\Support\Realtime;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rules\Password;

/** Member accounts: register, login, logout, forgot/reset password, profile. */
class AuthController extends Controller
{
    public function me(Request $r)
    {
        $m = $this->member();
        return response()->json(['member' => $m?->toPublic(), 'csrf' => csrf_token()], $m ? 200 : 401);
    }

    public function register(Request $r)
    {
        if ($r->filled('website')) return response()->json(['ok' => true]);
        $this->throttle('mreg:' . $r->ip(), 5, 3600, 'Too many sign-ups from this connection. Please try again later.');
        $d = $r->validate([
            'name'     => ['required', 'string', 'max:120'],
            'phone'    => ['required', 'regex:/^[0-9+\s()-]{7,30}$/'],
            'email'    => ['required', 'email:rfc', 'max:150'],
            'type'     => ['required', 'in:owner,agent,developer,buyer'],
            'password' => ['required', 'string', Password::min(10)->letters()->numbers(), 'max:200'],
            'terms'    => ['accepted'],
        ], ['terms.accepted' => 'Please accept the Terms of Use and Privacy Policy.', 'phone.regex' => 'Please enter a valid phone number.',
            'password.min' => 'Use a password of at least 10 characters with letters and numbers.']);
        if ($msg = Captcha::check($r)) $this->fail($msg, 422);
        $email = strtolower(trim($d['email']));
        if ($existing = Member::where('email', $email)->first()) {
            // Don't confirm to a stranger that this email has an account: tell the real owner by email instead
            $key = 'mreg-dup:' . sha1($email);
            if (!RateLimiter::tooManyAttempts($key, 1)) {
                RateLimiter::hit($key, 3600);
                try {
                    Mail::raw("Hello {$existing->name},\n\nSomeone tried to create a new Leonards Homes account with this email address. You already have an account, so nothing was changed.\n\nLog in: " . url('/account/login') . "\nForgot your password? " . url('/account/forgot') . "\n\nIf this wasn't you, you can ignore this email.\n\nLeonards Homes",
                        fn ($msg) => $msg->to($existing->email)->subject('Your Leonards Homes account'));
                } catch (\Throwable $e) { report($e); }
            }
            $this->fail('We could not create an account with these details. If you already have an account, please log in or reset your password.', 422);
        }

        $m = Member::create(['name' => trim(strip_tags($d['name'])), 'phone' => trim($d['phone']), 'email' => $email,
            'type' => $d['type'], 'password_hash' => Hash::make($d['password']), 'verified' => 0, 'active' => 1]);
        Auth::guard('member')->login($m);
        $r->session()->regenerate();
        $r->session()->regenerateToken();
        TourController::claim($r, $m);
        Realtime::staff('members', ['action' => 'created', 'id' => $m->id, 'toast' => "New member account: {$m->name} ({$m->type})"]);
        return response()->json(['member' => $m->fresh()->toPublic(), 'csrf' => csrf_token()]);
    }

    public function login(Request $r)
    {
        $email = strtolower(trim((string) $r->input('email')));
        // Limits per email+IP, per IP (any email) and per account (any IP) - see LoginGuard
        if ($msg = LoginGuard::blocked('mlogin', $email, $r)) $this->fail($msg, 429);
        $m = Member::where('email', $email)->where('active', 1)->first();
        if (!$m || !Hash::check((string) $r->input('password'), $m->password_hash)) {
            LoginGuard::failed('mlogin', $email, $r);
            $this->fail('Wrong email or password.', 401);
        }
        LoginGuard::succeeded('mlogin', $email, $r);
        Auth::guard('member')->login($m);
        $r->session()->regenerate();
        $r->session()->regenerateToken();
        $m->forceFill(['last_login_at' => now()])->save();
        TourController::claim($r, $m);
        return response()->json(['member' => $m->toPublic(), 'csrf' => csrf_token()]);
    }

    public function logout(Request $r)
    {
        Auth::guard('member')->logout();
        $r->session()->invalidate();
        $r->session()->regenerateToken();
        return response()->json(['ok' => true, 'csrf' => csrf_token()]);
    }

    /** Always answers the same way, so it can't be used to discover which emails have accounts. */
    public function forgot(Request $r)
    {
        $this->throttle('mforgot:' . $r->ip(), 5, 3600);
        $email = strtolower(trim((string) $r->input('email')));
        $m = filter_var($email, FILTER_VALIDATE_EMAIL) ? Member::where('email', $email)->where('active', 1)->first() : null;
        if ($m) {
            $token = bin2hex(random_bytes(32));
            DB::table('member_password_resets')->where('member_id', $m->id)->whereNull('used_at')->delete();
            DB::table('member_password_resets')->insert(['member_id' => $m->id, 'token_hash' => hash('sha256', $token), 'expires_at' => now()->addMinutes(60)]);
            $link = url('/account/reset?token=' . $token);
            try {
                Mail::raw("Hello {$m->name},\n\nUse this link within 60 minutes to set a new password for your Leonards Homes account:\n\n$link\n\nIf you did not ask for this, ignore this email.\n\nLeonards Homes",
                    fn ($msg) => $msg->to($m->email)->subject('Reset your Leonards Homes password'));
            } catch (\Throwable $e) { report($e); }
        }
        return response()->json(['ok' => true, 'message' => 'If an account exists for that email, we have sent a reset link. It expires in 60 minutes.']);
    }

    public function reset(Request $r)
    {
        $this->throttle('mreset:' . $r->ip(), 10, 3600);
        $r->validate(['token' => ['required', 'regex:/^[a-f0-9]{64}$/'], 'password' => ['required', 'string', Password::min(10)->letters()->numbers(), 'max:200']],
            ['token.regex' => 'This reset link is not valid.', 'password.min' => 'Use a password of at least 10 characters with letters and numbers.']);
        $row = DB::table('member_password_resets')->where('token_hash', hash('sha256', $r->input('token')))->whereNull('used_at')->where('expires_at', '>', now())->first();
        if (!$row) $this->fail('This reset link has expired or was already used. Please request a new one.', 422);
        DB::table('member_password_resets')->where('id', $row->id)->update(['used_at' => now()]);
        Member::where('id', $row->member_id)->update(['password_hash' => Hash::make($r->input('password'))]);
        return response()->json(['ok' => true]);
    }

    public function profile(Request $r)
    {
        $m = $this->member();
        $d = $r->validate([
            'name'  => ['required', 'string', 'max:120'],
            'phone' => ['required', 'regex:/^[0-9+\s()-]{7,30}$/'],
            'current_password' => ['nullable', 'string'],
            'new_password' => ['nullable', 'string', Password::min(10)->letters()->numbers(), 'max:200'],
        ]);
        // The account type (owner / agent / developer / buyer) is set at sign-up and changed only by
        // Leonards Homes staff (Admin › Members); anything sent here is ignored.
        $update = ['name' => trim(strip_tags($d['name'])), 'phone' => trim($d['phone'])];
        if (!empty($d['new_password'])) {
            if (!Hash::check((string) ($d['current_password'] ?? ''), $m->password_hash)) $this->fail('Your current password is not correct.', 422);
            $update['password_hash'] = Hash::make($d['new_password']);
        }
        $m->forceFill($update)->save();
        if (isset($update['password_hash'])) $r->session()->regenerate();
        return response()->json(['member' => $m->fresh()->toPublic(), 'csrf' => csrf_token()]);
    }
}
