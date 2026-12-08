<?php

use App\Http\Controllers\Admin\AnalyticsController;
use App\Http\Controllers\Admin\AuthController as StaffAuth;
use App\Http\Controllers\Admin\CrudController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\MenusController;
use App\Http\Controllers\Admin\PagesController;
use App\Http\Controllers\Admin\AccessController;
use App\Http\Controllers\Admin\TourController as StaffTours;
use App\Http\Controllers\Member\TourController as MemberTours;
use App\Http\Controllers\Member\NotificationController as MemberNotes;
use App\Http\Controllers\Admin\NotificationController as StaffNotes;
use App\Http\Controllers\Admin\PromotionController as StaffPromos;
use App\Http\Controllers\PromotionController as Promos;
use App\Http\Controllers\LeadController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\Member\AuthController as MemberAuth;
use App\Http\Controllers\Member\ListingController;
use App\Http\Controllers\PublicController;
use App\Http\Controllers\ShellController;
use App\Http\Controllers\StreamController;
use App\Http\Controllers\TrackController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| JSON API  (/api/...)  - clean URLs, no .php
|--------------------------------------------------------------------------
*/
Route::prefix('api')->group(function () {
    /* Public website */
    Route::get('site', [PublicController::class, 'site']);
    Route::get('build', [PublicController::class, 'build']);
    Route::get('home', [PublicController::class, 'home']);
    Route::get('about', [PublicController::class, 'about']);
    Route::get('properties', [PublicController::class, 'properties']);
    Route::get('properties/{id}', [PublicController::class, 'property'])->whereNumber('id');
    Route::get('pages/{slug}', [PublicController::class, 'page'])->where('slug', '[a-z0-9-]+');
    Route::get('blocks', [PublicController::class, 'blockData']);
    Route::get('appearance.css', [PublicController::class, 'appearanceCss']);
    Route::post('lead', [LeadController::class, 'lead']);
    Route::post('tour', [LeadController::class, 'tour']);
    Route::get('tours/availability', [LeadController::class, 'availability']);
    Route::post('consent', [LeadController::class, 'consent']);
    Route::get('visitor', [LeadController::class, 'visitor']);
    Route::get('promotions', [Promos::class, 'index']);
    Route::post('promotions/{id}/event', [Promos::class, 'event'])->whereNumber('id');
    Route::post('owner-lead', [LeadController::class, 'ownerLead']);
    // Tour booking fee (Paystack). /pay and /verify: 10 per minute per IP (checked in the controller)
    Route::get('tours/payment/verify', [PaymentController::class, 'verify']);
    Route::get('tour/payment', [PaymentController::class, 'verify']);
    Route::post('tours/{id}/pay', [PaymentController::class, 'pay'])->whereNumber('id');
    Route::post('tour/{id}/pay', [PaymentController::class, 'pay'])->whereNumber('id');
    Route::post('tour/{id}/pay-later', [PaymentController::class, 'later'])->whereNumber('id');
    Route::post('payments/paystack/webhook', [PaymentController::class, 'webhook']);
    Route::post('paystack/webhook', [PaymentController::class, 'webhook']);   // older webhook address
    // Opened in a browser (GET): explain instead of "Not found". Paystack itself always POSTs.
    Route::get('payments/paystack/webhook', [PaymentController::class, 'webhookInfo']);
    Route::get('paystack/webhook', [PaymentController::class, 'webhookInfo']);
    Route::post('track', [TrackController::class, 'store']);
    Route::get('stream/public', [StreamController::class, 'publicStream']);
    Route::get('events/public', [StreamController::class, 'publicPoll'])->middleware('throttle:30,1');

    /* Member area (own session cookie: lh_member) */
    Route::prefix('account')->group(function () {
        Route::get('me', [MemberAuth::class, 'me']);
        Route::post('register', [MemberAuth::class, 'register']);
        Route::post('login', [MemberAuth::class, 'login']);
        Route::post('forgot', [MemberAuth::class, 'forgot']);
        Route::post('reset', [MemberAuth::class, 'reset']);
        Route::middleware('member')->group(function () {
            Route::post('logout', [MemberAuth::class, 'logout']);
            Route::post('profile', [MemberAuth::class, 'profile']);
            Route::get('listings', [ListingController::class, 'index']);
            Route::post('listings', [ListingController::class, 'store']);
            Route::get('listings/{id}', [ListingController::class, 'show'])->whereNumber('id');
            Route::put('listings/{id}', [ListingController::class, 'update'])->whereNumber('id');
            Route::delete('listings/{id}', [ListingController::class, 'destroy'])->whereNumber('id');
            Route::post('listings/{id}/submit', [ListingController::class, 'submit'])->whereNumber('id');
            Route::post('listings/{id}/status', [ListingController::class, 'setStatus'])->whereNumber('id');
            Route::post('listings/{id}/photos', [ListingController::class, 'photoAdd'])->whereNumber('id');
            Route::post('listings/{id}/photos/order', [ListingController::class, 'photoOrder'])->whereNumber('id');
            Route::delete('listings/{id}/photos/{photo}', [ListingController::class, 'photoRemove'])->whereNumber(['id', 'photo']);
            Route::get('inbox', [ListingController::class, 'inbox']);
            Route::get('tours', [MemberTours::class, 'index']);
            Route::post('tours/{id}/cancel', [MemberTours::class, 'cancel'])->whereNumber('id');
            Route::post('tours/{id}/pay', [MemberTours::class, 'pay'])->whereNumber('id');
            Route::get('notifications', [MemberNotes::class, 'index']);
            Route::get('notifications/count', [MemberNotes::class, 'count']);
            Route::post('notifications/read-all', [MemberNotes::class, 'readAll']);
            Route::post('notifications/{id}/read', [MemberNotes::class, 'read'])->whereNumber('id');
            Route::get('stream', [StreamController::class, 'memberStream']);
            Route::get('events', [StreamController::class, 'memberPoll']);
        });
    });

    /* Admin dashboard (own session cookie: lh_staff) */
    Route::prefix('admin')->group(function () {
        Route::get('me', [StaffAuth::class, 'me']);
        Route::post('login', [StaffAuth::class, 'login']);
        Route::post('setup', [StaffAuth::class, 'setup']);
        Route::middleware('staff')->group(function () {
            Route::post('logout', [StaffAuth::class, 'logout']);
            Route::post('password', [StaffAuth::class, 'password']);
            Route::get('stream', [StreamController::class, 'staffStream']);
            Route::get('events', [StreamController::class, 'staffPoll']);
            Route::get('stats', [DashboardController::class, 'stats']);
            Route::get('badges', [DashboardController::class, 'badges']);
            Route::get('staff-list', [DashboardController::class, 'staffList']);
            Route::post('upload', [DashboardController::class, 'upload']);
            Route::post('upload-video', [DashboardController::class, 'uploadVideo']);
            Route::get('media', [DashboardController::class, 'media']);
            Route::delete('media/{id}', [DashboardController::class, 'mediaDelete'])->whereNumber('id');

            // Generic sections (permission checked per entity)
            Route::get('e/{entity}', [CrudController::class, 'index']);
            Route::post('e/{entity}', [CrudController::class, 'save']);
            Route::delete('e/{entity}/{id}', [CrudController::class, 'destroy'])->whereNumber('id');

            Route::middleware('staff:properties')->group(function () {
                Route::get('properties/{id}/photos', [DashboardController::class, 'photos'])->whereNumber('id');
                Route::post('properties/{id}/slideshow', [DashboardController::class, 'slideshow'])->whereNumber('id');
                Route::get('properties/handlers', [DashboardController::class, 'handlers']);
                Route::post('properties/handlers', [DashboardController::class, 'saveHandlers']);
                Route::post('properties/{id}/photos', [DashboardController::class, 'photoAdd'])->whereNumber('id');
                Route::post('properties/{id}/photos/order', [DashboardController::class, 'photoOrder'])->whereNumber('id');
                Route::delete('properties/{id}/photos/{photo}', [DashboardController::class, 'photoRemove'])->whereNumber(['id', 'photo']);
            });
            Route::middleware('staff:tours')->group(function () {
                Route::post('tours/{id}/reschedule', [StaffTours::class, 'reschedule'])->whereNumber('id');
                Route::get('tours/{id}/payments', [StaffTours::class, 'payments'])->whereNumber('id');
                Route::post('tours/{id}/payment', [StaffTours::class, 'setPayment'])->whereNumber('id');
                Route::get('tours/payments/export', [StaffTours::class, 'exportPayments']);
                Route::get('tours/payments', [StaffTours::class, 'paymentList']);
            });
            // Booking fee settings: Super Admin + Manager (checked in the controller), also opened from Tour Bookings
            Route::get('settings/tour-fee', [DashboardController::class, 'tourFee']);
            Route::post('settings/tour-fee', [DashboardController::class, 'saveTourFee']);
            Route::middleware('staff:promotions')->group(function () {
                Route::get('promotions', [StaffPromos::class, 'index']);
                Route::post('promotions', [StaffPromos::class, 'save']);
                Route::post('promotions/{id}/active', [StaffPromos::class, 'active'])->whereNumber('id');
                Route::get('promotions/{id}/stats', [StaffPromos::class, 'stats'])->whereNumber('id');
                Route::delete('promotions/{id}', [StaffPromos::class, 'destroy'])->whereNumber('id');
            });
            Route::middleware('staff:notifications')->group(function () {
                Route::get('notifications', [StaffNotes::class, 'index']);
                Route::post('notifications', [StaffNotes::class, 'save']);
                Route::post('notifications/preview', [StaffNotes::class, 'preview']);
                Route::get('notifications/members', [StaffNotes::class, 'members']);
                Route::get('notifications/log', [StaffNotes::class, 'log']);
                Route::post('notifications/{id}/send', [StaffNotes::class, 'send'])->whereNumber('id');
                Route::post('notifications/{id}/cancel', [StaffNotes::class, 'cancel'])->whereNumber('id');
                Route::delete('notifications/{id}', [StaffNotes::class, 'destroy'])->whereNumber('id');
            });
            Route::middleware('staff:review')->group(function () {
                Route::get('review', [DashboardController::class, 'review']);
                Route::post('review/{id}', [DashboardController::class, 'decide'])->whereNumber('id');
            });
            Route::middleware('staff:settings')->group(function () {
                Route::get('settings', [DashboardController::class, 'settings']);
                Route::post('settings', [DashboardController::class, 'saveSettings']);
                Route::post('settings/paystack', [DashboardController::class, 'paystackSave']);
                Route::delete('settings/paystack', [DashboardController::class, 'paystackRemove']);
            });
            Route::get('activity', [DashboardController::class, 'activity'])->middleware('staff:activity');

            // Pages + Legal (permission checked by page type)
            Route::get('pages', [PagesController::class, 'index']);
            Route::post('pages', [PagesController::class, 'save']);
            Route::get('pages/{id}', [PagesController::class, 'show'])->whereNumber('id');
            Route::post('pages/{id}/status', [PagesController::class, 'setStatus'])->whereNumber('id');
            Route::post('pages/{id}/duplicate', [PagesController::class, 'duplicate'])->whereNumber('id');
            Route::delete('pages/{id}', [PagesController::class, 'destroy'])->whereNumber('id');

            Route::middleware('staff:menus')->group(function () {
                Route::get('menus', [MenusController::class, 'index']);
                Route::post('menus/{id}', [MenusController::class, 'save'])->whereNumber('id');
                Route::post('menus/{id}/visible', [MenusController::class, 'toggleMenu'])->whereNumber('id');
                Route::post('menu-items/{id}/visible', [MenusController::class, 'toggleItem'])->whereNumber('id');
            });
            Route::middleware('staff:appearance')->group(function () {
                Route::get('appearance', [MenusController::class, 'appearance']);
                Route::post('appearance', [MenusController::class, 'saveAppearance']);
            });
            Route::middleware('staff:access')->group(function () {
                Route::get('access', [AccessController::class, 'index']);
                Route::post('access/roles', [AccessController::class, 'saveRoles']);
                Route::post('access/users/{id}', [AccessController::class, 'saveUser'])->whereNumber('id');
                Route::post('access/users/{id}/password', [AccessController::class, 'resetPassword'])->whereNumber('id');
                Route::post('access/reassign', [AccessController::class, 'reassign']);
            });
            Route::middleware('staff:analytics')->group(function () {
                Route::get('analytics', [AnalyticsController::class, 'index']);
                Route::get('analytics/live', [AnalyticsController::class, 'live']);
                Route::get('analytics/export', [AnalyticsController::class, 'export']);
            });
        });
    });

    Route::any('{any}', fn () => response()->json(['error' => 'Not found.'], 404))->where('any', '.*');
});

/*
|--------------------------------------------------------------------------
| Old .html / .php addresses -> clean URLs (301)
|--------------------------------------------------------------------------
*/
Route::redirect('/index.html', '/', 301);
Route::redirect('/index.php', '/', 301);
Route::redirect('/about.html', '/about', 301);
Route::redirect('/about.php', '/about', 301);
Route::redirect('/privacy.html', '/privacy', 301);
Route::redirect('/cookies.html', '/cookies', 301);
Route::redirect('/terms.html', '/terms', 301);
Route::redirect('/admin/index.html', '/admin', 301);
Route::get('/property.html', [ShellController::class, 'legacyProperty']);
Route::get('/page.html', [ShellController::class, 'legacyPage']);
Route::get('/page', [ShellController::class, 'legacyPage']);

/*
|--------------------------------------------------------------------------
| Pages (React app shell with server-side SEO tags)
|--------------------------------------------------------------------------
*/
Route::get('/robots.txt', [\App\Http\Controllers\SeoController::class, 'robots']);
Route::get('/sitemap.xml', [\App\Http\Controllers\SeoController::class, 'sitemap']);
Route::get('/admin/{any?}', [ShellController::class, 'admin'])->where('any', '.*');
Route::get('/account/{any?}', [ShellController::class, 'account'])->where('any', '.*');
Route::get('/property/{id}', [ShellController::class, 'property'])->whereNumber('id');
Route::get('/p/{slug}', [ShellController::class, 'page'])->where('slug', '[a-z0-9-]+');
Route::get('/{slug}', [ShellController::class, 'page'])->whereIn('slug', ['privacy', 'cookies', 'terms']);
Route::get('/preview', [ShellController::class, 'preview']);
Route::get('/', [ShellController::class, 'site']);
Route::get('/about', [ShellController::class, 'site']);
Route::get('/properties', [ShellController::class, 'site']);
Route::get('/tour/payment', [ShellController::class, 'site']);
Route::get('/tour/receipt/{id}', [PaymentController::class, 'receipt'])->whereNumber('id')->middleware('signed')->name('tour.receipt');
Route::fallback([ShellController::class, 'site']);
