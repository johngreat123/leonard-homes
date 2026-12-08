<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Property videos, show/hide for whole menus, and a media library of uploaded WebP images and compressed videos. */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('properties', 'video')) DB::statement("ALTER TABLE properties ADD COLUMN video VARCHAR(500) NULL, ADD COLUMN video_poster VARCHAR(500) NULL");
        if (!Schema::hasColumn('menus', 'visible')) DB::statement("ALTER TABLE menus ADD COLUMN visible TINYINT(1) NOT NULL DEFAULT 1");
        if (!Schema::hasTable('media')) DB::statement("CREATE TABLE media (
            id INT AUTO_INCREMENT PRIMARY KEY,
            kind ENUM('image','video') NOT NULL,
            path VARCHAR(500) NOT NULL,
            thumb VARCHAR(500) NULL,
            folder VARCHAR(30) NOT NULL DEFAULT 'media',
            bytes INT NOT NULL DEFAULT 0,
            width SMALLINT NULL, height SMALLINT NULL,
            compressed TINYINT(1) NOT NULL DEFAULT 1,
            created_by INT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX (kind, created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    public function down(): void
    {
        Schema::dropIfExists('media');
    }
};
