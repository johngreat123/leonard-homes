<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/** Remove the "Staff Login" link from the public footer (staff go to /admin directly). */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('menu_items')->where('url', '/admin')->where('label', 'Staff Login')->delete();
        DB::table('settings')->updateOrInsert(['key_name' => 'menu_version'],
            ['value' => (string) ((int) DB::table('settings')->where('key_name', 'menu_version')->value('value') + 1)]);
        Cache::forget('lh_settings');
    }

    public function down(): void
    {
        $menu = DB::table('menu_items')->where('label', 'Cookie settings')->value('menu_id');
        if ($menu) DB::table('menu_items')->insert(['menu_id' => $menu, 'label' => 'Staff Login', 'type' => 'custom_url', 'url' => '/admin', 'sort_order' => 7]);
    }
};
