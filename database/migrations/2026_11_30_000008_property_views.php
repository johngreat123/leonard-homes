<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Anonymous view counter per property (shown to staff and to the owner). Starts from the analytics already recorded. */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('properties', 'views')) {
            DB::statement('ALTER TABLE properties ADD views INT UNSIGNED NOT NULL DEFAULT 0 AFTER featured');
            DB::statement('UPDATE properties p JOIN (SELECT property_id, COUNT(*) n FROM page_views WHERE property_id IS NOT NULL GROUP BY property_id) v ON v.property_id = p.id SET p.views = v.n');
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('properties', 'views')) DB::statement('ALTER TABLE properties DROP COLUMN views');
    }
};
