<?php

use Illuminate\Support\Facades\Schedule;

// Daily clean-up of expired data (see app/Console/Commands/Cleanup.php).
// Needs one cron / Task Scheduler entry running "php artisan schedule:run" every minute - see README.
Schedule::command('lh:cleanup')->dailyAt('03:15');
// Refresh the visitor-location database (DB-IP Lite / MaxMind GeoLite2) once a month
Schedule::command('lh:geoip')->monthlyOn(5, '04:10');
// Turn new / changed listing photos into photo videos (ffmpeg)
Schedule::command('lh:slideshows')->everyFiveMinutes()->withoutOverlapping(30);
// Send scheduled notifications (also triggered on page loads, at most once a minute, as a fallback)
Schedule::call(fn () => \App\Support\Notify::dispatchDue())->name('lh-notify')->everyMinute()->withoutOverlapping(5);
// Unpaid "Pay now" tours: final check with Paystack, then their time slot is free again (also done on page loads)
Schedule::call(fn () => \App\Support\TourCapacity::checkExpired())->name('lh-tour-holds')->everyFiveMinutes()->withoutOverlapping(5);
// Heartbeat: proves the scheduler is running (checked by "php artisan lh:security-check")
Schedule::call(fn () => @file_put_contents(storage_path('app/schedule-heartbeat'), (string) time()))->name('lh-heartbeat')->everyMinute();
