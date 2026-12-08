<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/** Switch the main brand colour to the Leonards bright blue (#1592e6) unless an admin already changed it. */
return new class extends Migration
{
    public function up(): void
    {
        $row = DB::table('settings')->where('key_name', 'appearance')->value('value');
        $a = json_decode((string) $row, true);
        if (is_array($a) && strtolower($a['primary'] ?? '') === '#38bdf8') {
            $a['primary'] = '#1592e6';
            DB::table('settings')->where('key_name', 'appearance')->update(['value' => json_encode($a)]);
            $v = (int) DB::table('settings')->where('key_name', 'appearance_version')->value('value');
            DB::table('settings')->where('key_name', 'appearance_version')->update(['value' => (string) ($v + 1)]);
            Cache::forget('lh_settings');
        }
    }

    public function down(): void {}
};
