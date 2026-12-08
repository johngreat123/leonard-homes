<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * - Tour booking fee: pay now (Paystack: Mobile Money / card) or pay on arrival
 * - Hidden "developer" staff role + per-user custom access
 * - "search" menu style: the Properties menu opens a search dropdown
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE users MODIFY role ENUM('developer','super_admin','manager','agent','marketing') NOT NULL DEFAULT 'agent'");
        if (!Schema::hasColumn('users', 'sections')) DB::statement('ALTER TABLE users ADD sections TEXT NULL AFTER role');

        if (!Schema::hasColumn('tour_bookings', 'payment_option')) {
            DB::statement("ALTER TABLE tour_bookings
                ADD payment_option ENUM('pay_now','pay_on_arrival','none') NOT NULL DEFAULT 'none' AFTER note,
                ADD payment_status ENUM('not_required','unpaid','paid','failed','refunded','waived') NOT NULL DEFAULT 'not_required' AFTER payment_option,
                ADD fee_amount DECIMAL(10,2) NULL AFTER payment_status,
                ADD payment_method VARCHAR(40) NULL AFTER fee_amount,
                ADD payment_ref VARCHAR(80) NULL AFTER payment_method,
                ADD paid_at TIMESTAMP NULL AFTER payment_ref,
                ADD UNIQUE KEY tour_payment_ref (payment_ref)");
        }

        DB::statement("ALTER TABLE menu_items MODIFY style ENUM('link','button','search') NOT NULL DEFAULT 'link'");
        // Header + mobile "Our Properties" -> "Properties" search dropdown (keeps its submenu links)
        DB::table('menu_items')->whereNull('parent_id')->where('url', '/properties')->where('style', 'link')
            ->update(['label' => 'Properties', 'style' => 'search']);

        $defaults = [
            'tour_fee_enabled' => '1',
            'tour_fee_amount'  => '100',
            'tour_fee_note'    => 'The booking fee secures your viewing slot with an agent.',
            'pay_momo_number'  => '',
            'pay_momo_name'    => '',
        ];
        foreach ($defaults as $k => $v) {
            if (!DB::table('settings')->where('key_name', $k)->exists()) DB::table('settings')->insert(['key_name' => $k, 'value' => $v]);
        }
        DB::table('settings')->updateOrInsert(['key_name' => 'menu_version'], ['value' => (string) ((int) DB::table('settings')->where('key_name', 'menu_version')->value('value') + 1)]);

        \Illuminate\Support\Facades\Cache::forget('lh_settings');
    }

    public function down(): void
    {
        DB::table('users')->where('role', 'developer')->update(['role' => 'super_admin']);
        DB::statement("ALTER TABLE users MODIFY role ENUM('super_admin','manager','agent','marketing') NOT NULL DEFAULT 'agent'");
        DB::table('menu_items')->where('style', 'search')->update(['style' => 'link']);
        DB::statement("ALTER TABLE menu_items MODIFY style ENUM('link','button') NOT NULL DEFAULT 'link'");
    }
};
