<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

// Read .env into $_SERVER/$_ENV only, never the process-wide putenv() table. Under threaded Apache + mod_php
// (XAMPP on Windows) every request shares that table, and PHP clears a request's putenv() values when it ends,
// so parallel requests (e.g. the Paystack return page) randomly lost APP_KEY / DB settings and failed with
// "No application encryption key has been specified". $_SERVER/$_ENV are per request, so this is thread-safe.
\Illuminate\Support\Env::disablePutenv();

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        // Separate session cookie per area (public / admin / member) - must run before StartSession
        $middleware->web(prepend: [\App\Http\Middleware\SessionArea::class]);
        // CSP, HSTS (on HTTPS), Permissions-Policy and friends on every response
        $middleware->append(\App\Http\Middleware\SecurityHeaders::class);
        $middleware->alias([
            'staff'  => \App\Http\Middleware\StaffOnly::class,
            'member' => \App\Http\Middleware\MemberOnly::class,
        ]);
        // Analytics beacons (navigator.sendBeacon) cannot send headers; that endpoint
        // only accepts whitelisted, rate-limited, anonymous events.
        // The Paystack webhook is called server-to-server and checked with an HMAC signature instead.
        // Analytics beacons (counters only, rate-limited) are sent from the website and the member area
        $middleware->validateCsrfTokens(except: ['api/track', 'api/paystack/webhook', 'api/payments/paystack/webhook', 'api/promotions/*/event']);
        // Set and read by the browser (cookie banner + consent-based analytics), so not encrypted
        $middleware->encryptCookies(except: ['lh_consent', 'lh_vid', 'lh_sid']);
        // Only trust X-Forwarded-For from proxies listed in .env (e.g. Cloudflare)
        $proxies = array_filter(array_map('trim', explode(',', (string) env('TRUSTED_PROXY_IPS', ''))));
        if ($proxies) {
            $middleware->trustProxies(at: $proxies);
        }
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // API routes always answer in JSON with a friendly message
        $exceptions->shouldRenderJsonWhen(fn (Request $r) => $r->is('api/*') || $r->expectsJson());
        $exceptions->render(function (\Illuminate\Session\TokenMismatchException $e, Request $r) {
            return response()->json(['error' => 'Your security token expired. Please refresh the page and try again.'], 419);
        });
        $exceptions->render(function (\Illuminate\Validation\ValidationException $e, Request $r) {
            if ($r->is('api/*')) {
                return response()->json(['error' => collect($e->errors())->flatten()->first(), 'errors' => $e->errors()], 422);
            }
        });
        $exceptions->render(function (\Illuminate\Http\Exceptions\ThrottleRequestsException $e, Request $r) {
            return response()->json(['error' => 'Too many requests. Please wait a moment and try again.'], 429);
        });
        $exceptions->render(function (\Symfony\Component\HttpKernel\Exception\HttpException $e, Request $r) {
            if ($r->is('api/*')) {
                return response()->json(['error' => $e->getMessage() ?: 'Request failed.'], $e->getStatusCode());
            }
        });
        $exceptions->render(function (\Throwable $e, Request $r) {
            if ($r->is('api/*') && !config('app.debug')) {
                report($e);
                return response()->json(['error' => 'Server error. Please try again later.'], 500);
            }
        });
    })->create();
