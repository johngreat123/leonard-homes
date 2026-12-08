<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Listings: no more video file uploads.
 *  - youtube: optional YouTube video ID (owner or staff paste a link)
 *  - slideshow_hash: fingerprint of the photos used for the auto-made "photo video"
 *    (properties.video), so it is re-made only when the photos change.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('properties', 'youtube')) DB::statement('ALTER TABLE properties ADD youtube VARCHAR(20) NULL AFTER video_poster');
        if (!Schema::hasColumn('properties', 'slideshow_hash')) DB::statement('ALTER TABLE properties ADD slideshow_hash CHAR(40) NULL AFTER youtube');
    }

    public function down(): void
    {
        if (Schema::hasColumn('properties', 'slideshow_hash')) DB::statement('ALTER TABLE properties DROP COLUMN slideshow_hash');
        if (Schema::hasColumn('properties', 'youtube')) DB::statement('ALTER TABLE properties DROP COLUMN youtube');
    }
};
