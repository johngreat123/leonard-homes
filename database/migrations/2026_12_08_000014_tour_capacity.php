<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Tour capacity: how many tours can be booked per day and per time slot (0 = no limit).
 * Cancelled bookings don't count. Checked by the server under a row lock when a visitor books.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('settings')->insertOrIgnore([
            ['key_name' => 'tour_max_per_day', 'value' => '0'],
            ['key_name' => 'tour_max_per_slot', 'value' => '1'],
        ]);
        Cache::forget('lh_settings');
    }

    public function down(): void
    {
        DB::table('settings')->whereIn('key_name', ['tour_max_per_day', 'tour_max_per_slot'])->delete();
        Cache::forget('lh_settings');
    }
};
