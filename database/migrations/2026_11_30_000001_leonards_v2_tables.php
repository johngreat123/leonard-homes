<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * New tables and columns for Phases 1-7 (the Laravel version of "migration_002.sql").
 * Safe to run on the existing database: it only adds, never removes.
 */
return new class extends Migration
{
    private function addColumn(string $table, string $column, string $definition): void
    {
        if (!Schema::hasColumn($table, $column)) DB::statement("ALTER TABLE `$table` ADD COLUMN `$column` $definition");
    }

    private function create(string $table, string $sql): void
    {
        if (!Schema::hasTable($table)) DB::statement($sql . ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
    }

    public function up(): void
    {
        /* ---------- Phase 3: members (needed by properties FK) ---------- */
        $this->create('members', "CREATE TABLE members (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(120) NOT NULL,
            phone VARCHAR(30) NOT NULL,
            email VARCHAR(150) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            type ENUM('owner','agent','developer') NOT NULL DEFAULT 'owner',
            verified TINYINT(1) NOT NULL DEFAULT 0,
            active TINYINT(1) NOT NULL DEFAULT 1,
            last_login_at DATETIME NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
        $this->create('member_password_resets', "CREATE TABLE member_password_resets (
            id INT AUTO_INCREMENT PRIMARY KEY,
            member_id INT NOT NULL,
            token_hash CHAR(64) NOT NULL,
            expires_at DATETIME NOT NULL,
            used_at DATETIME NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX (token_hash),
            FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE)");

        /* ---------- Phase 1 + 3: properties detail, review workflow, "posted by" ---------- */
        $this->addColumn('properties', 'category', "VARCHAR(40) NULL AFTER type");
        $this->addColumn('properties', 'size', "VARCHAR(60) NULL AFTER baths");
        $this->addColumn('properties', 'features', "TEXT NULL");
        $this->addColumn('properties', 'map_query', "VARCHAR(255) NULL");
        $this->addColumn('properties', 'meta_title', "VARCHAR(200) NULL");
        $this->addColumn('properties', 'meta_description', "VARCHAR(300) NULL");
        $this->addColumn('properties', 'posted_by', "ENUM('staff','member') NOT NULL DEFAULT 'staff'");
        $this->addColumn('properties', 'member_id', "INT NULL");
        $this->addColumn('properties', 'created_by', "INT NULL");
        $this->addColumn('properties', 'review_status', "ENUM('draft','pending','approved','rejected','changes_requested') NOT NULL DEFAULT 'approved'");
        $this->addColumn('properties', 'review_reason', "TEXT NULL");
        $this->addColumn('properties', 'submitted_at', "DATETIME NULL");
        $this->addColumn('properties', 'wizard_step', "TINYINT NOT NULL DEFAULT 1");
        $this->addColumn('properties', 'updated_by', "INT NULL");
        $this->addColumn('properties', 'updated_at', "TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP");
        try { DB::statement('ALTER TABLE properties ADD INDEX idx_review (review_status, status)'); } catch (\Throwable $e) {}
        try { DB::statement('ALTER TABLE properties ADD INDEX idx_member (member_id)'); } catch (\Throwable $e) {}

        $this->create('property_images', "CREATE TABLE property_images (
            id INT AUTO_INCREMENT PRIMARY KEY,
            property_id INT NOT NULL,
            path VARCHAR(500) NOT NULL,
            thumb VARCHAR(500) NULL,
            alt VARCHAR(200) NULL,
            width SMALLINT NULL, height SMALLINT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            is_cover TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX (property_id, sort_order),
            FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE)");

        $this->create('slides', "CREATE TABLE slides (
            id INT AUTO_INCREMENT PRIMARY KEY,
            title VARCHAR(200) NOT NULL,
            subtitle TEXT NULL,
            image VARCHAR(500) NOT NULL,
            button_label VARCHAR(60) NULL,
            button_url VARCHAR(500) NULL,
            sort_order INT NOT NULL DEFAULT 0,
            active TINYINT(1) NOT NULL DEFAULT 1)");

        /* Leads linked to a property (and to the member who owns that listing) */
        $this->addColumn('leads', 'property_id', "INT NULL");
        $this->addColumn('leads', 'member_id', "INT NULL");
        $this->addColumn('leads', 'updated_at', "TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP");

        /* ---------- Phase 2: tour bookings ---------- */
        $this->create('tour_bookings', "CREATE TABLE tour_bookings (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(120) NOT NULL,
            phone VARCHAR(30) NOT NULL,
            email VARCHAR(150) NULL,
            property_id INT NULL,
            property_title VARCHAR(200) NULL,
            member_id INT NULL,
            tour_date DATE NOT NULL,
            time_slot VARCHAR(20) NOT NULL,
            tour_type ENUM('in_person','video') NOT NULL DEFAULT 'in_person',
            note TEXT NULL,
            status ENUM('requested','confirmed','completed','cancelled','no_show') NOT NULL DEFAULT 'requested',
            assigned_to INT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
            INDEX (status), INDEX (tour_date), INDEX (assigned_to), INDEX (member_id),
            FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
            FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE SET NULL)");

        /* ---------- Phase 4 + 6: pages (legal + custom page builder) ---------- */
        $this->create('pages', "CREATE TABLE pages (
            id INT AUTO_INCREMENT PRIMARY KEY,
            slug VARCHAR(120) NOT NULL UNIQUE,
            title VARCHAR(200) NOT NULL,
            type ENUM('custom','legal') NOT NULL DEFAULT 'custom',
            status ENUM('draft','published') NOT NULL DEFAULT 'draft',
            body MEDIUMTEXT NULL,
            sections LONGTEXT NULL,
            meta_title VARCHAR(200) NULL,
            meta_description VARCHAR(300) NULL,
            og_image VARCHAR(500) NULL,
            show_in_menu TINYINT(1) NOT NULL DEFAULT 0,
            version INT NOT NULL DEFAULT 1,
            updated_by INT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NULL DEFAULT NULL)");

        $this->create('consent_log', "CREATE TABLE consent_log (
            id INT AUTO_INCREMENT PRIMARY KEY,
            consent_id CHAR(32) NULL,
            choice ENUM('accept_all','reject_non_essential','custom') NOT NULL,
            analytics TINYINT(1) NOT NULL DEFAULT 0,
            policy_version VARCHAR(20) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX (created_at))");

        /* ---------- Phase 5: analytics ---------- */
        $this->create('visitor_sessions', "CREATE TABLE visitor_sessions (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            session_key CHAR(32) NOT NULL UNIQUE,
            visitor_id CHAR(32) NOT NULL,
            started_at DATETIME NOT NULL,
            last_seen_at DATETIME NOT NULL,
            page_count INT NOT NULL DEFAULT 0,
            duration_sec INT NOT NULL DEFAULT 0,
            ip_anon VARCHAR(45) NULL,
            ip_full VARCHAR(45) NULL,
            country VARCHAR(80) NOT NULL DEFAULT 'Unknown',
            country_code CHAR(2) NULL,
            region VARCHAR(100) NOT NULL DEFAULT 'Unknown',
            city VARCHAR(100) NOT NULL DEFAULT 'Unknown',
            device VARCHAR(20) NULL, browser VARCHAR(40) NULL, os VARCHAR(40) NULL,
            referrer VARCHAR(500) NULL, ref_domain VARCHAR(190) NULL,
            utm_source VARCHAR(100) NULL, utm_medium VARCHAR(100) NULL, utm_campaign VARCHAR(150) NULL,
            utm_content VARCHAR(150) NULL, utm_term VARCHAR(150) NULL,
            landing_page VARCHAR(255) NULL,
            INDEX (started_at), INDEX (last_seen_at), INDEX (visitor_id), INDEX (country))");
        $this->create('page_views', "CREATE TABLE page_views (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            session_id BIGINT NOT NULL,
            visitor_id CHAR(32) NOT NULL,
            view_key CHAR(16) NULL,
            page VARCHAR(255) NOT NULL,
            title VARCHAR(200) NULL,
            property_id INT NULL,
            duration_sec INT NOT NULL DEFAULT 0,
            max_scroll TINYINT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL,
            INDEX (created_at), INDEX (page), INDEX (property_id), INDEX (session_id), INDEX (view_key))");
        $this->create('events', "CREATE TABLE events (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            session_id BIGINT NOT NULL,
            visitor_id CHAR(32) NOT NULL,
            name VARCHAR(40) NOT NULL,
            page VARCHAR(255) NULL,
            property_id INT NULL,
            meta TEXT NULL,
            created_at DATETIME NOT NULL,
            INDEX (created_at), INDEX (name), INDEX (page), INDEX (property_id))");
        $this->create('analytics_monthly', "CREATE TABLE analytics_monthly (
            month CHAR(7) NOT NULL,
            metric VARCHAR(40) NOT NULL,
            dim VARCHAR(190) NOT NULL DEFAULT '',
            value INT NOT NULL DEFAULT 0,
            PRIMARY KEY (month, metric, dim))");

        /* ---------- Phase 6: menus ---------- */
        $this->create('menus', "CREATE TABLE menus (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(80) NOT NULL,
            location ENUM('header','mobile','footer_1','footer_2') NOT NULL UNIQUE)");
        $this->create('menu_items', "CREATE TABLE menu_items (
            id INT AUTO_INCREMENT PRIMARY KEY,
            menu_id INT NOT NULL,
            parent_id INT NULL,
            label VARCHAR(80) NOT NULL,
            type ENUM('page','property_category','anchor','custom_url') NOT NULL DEFAULT 'custom_url',
            target_id VARCHAR(80) NULL,
            url VARCHAR(500) NULL,
            open_in_new_tab TINYINT(1) NOT NULL DEFAULT 0,
            icon VARCHAR(30) NULL,
            style ENUM('link','button') NOT NULL DEFAULT 'link',
            visible TINYINT(1) NOT NULL DEFAULT 1,
            sort_order INT NOT NULL DEFAULT 0,
            INDEX (menu_id, parent_id, sort_order),
            FOREIGN KEY (menu_id) REFERENCES menus(id) ON DELETE CASCADE)");

        /* ---------- Phase 7: real-time event queue ---------- */
        $this->create('realtime_events', "CREATE TABLE realtime_events (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            channel VARCHAR(40) NOT NULL,
            audience ENUM('staff','role','user','member','public') NOT NULL,
            audience_id VARCHAR(40) NULL,
            payload TEXT NOT NULL,
            created_at DATETIME NOT NULL,
            INDEX (created_at))");
    }

    public function down(): void
    {
        foreach (['realtime_events', 'menu_items', 'menus', 'analytics_monthly', 'events', 'page_views', 'visitor_sessions',
                  'consent_log', 'pages', 'tour_bookings', 'slides', 'property_images', 'member_password_resets'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
