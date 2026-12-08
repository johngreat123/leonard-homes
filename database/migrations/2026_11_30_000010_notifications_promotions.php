<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Notification Center + promotions + owner leads.
 *   notifications            one row per member per message (saved alerts: unread / read)
 *   notification_campaigns   messages written by staff (audience, schedule, delivery status)
 *   promotions               popup banners (images, button, dates, frequency) + view/click counters
 *   promotion_daily          per-day views / clicks / closes for each promotion
 *   leads.lead_type/details  owner leads from the "Sell or let your property" form
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('notification_campaigns')) {
            DB::statement("CREATE TABLE notification_campaigns (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(200) NOT NULL,
                body MEDIUMTEXT NULL,
                url VARCHAR(500) NULL,
                kind ENUM('announcement','promotion','update','system') NOT NULL DEFAULT 'announcement',
                audience ENUM('all','owners','buyers','types','selected') NOT NULL DEFAULT 'all',
                audience_types VARCHAR(100) NULL,
                member_ids TEXT NULL,
                send_at DATETIME NULL,
                status ENUM('draft','scheduled','sending','sent','cancelled') NOT NULL DEFAULT 'draft',
                sent_at DATETIME NULL,
                recipients INT UNSIGNED NOT NULL DEFAULT 0,
                created_by INT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
                INDEX (status, send_at),
                FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL)");
        }
        if (!Schema::hasTable('notifications')) {
            DB::statement("CREATE TABLE notifications (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                member_id INT NOT NULL,
                kind VARCHAR(20) NOT NULL DEFAULT 'system',
                title VARCHAR(255) NOT NULL,
                body MEDIUMTEXT NULL,
                url VARCHAR(500) NULL,
                campaign_id INT NULL,
                read_at TIMESTAMP NULL DEFAULT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_member_read (member_id, read_at),
                INDEX idx_campaign (campaign_id),
                INDEX idx_created (created_at),
                FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
                FOREIGN KEY (campaign_id) REFERENCES notification_campaigns(id) ON DELETE CASCADE)");
        }
        if (!Schema::hasTable('promotions')) {
            DB::statement("CREATE TABLE promotions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(160) NOT NULL,
                description MEDIUMTEXT NULL,
                images TEXT NULL,
                button_label VARCHAR(60) NULL,
                button_url VARCHAR(500) NULL,
                placement ENUM('site','dashboard','both') NOT NULL DEFAULT 'site',
                frequency ENUM('once','daily','session','always') NOT NULL DEFAULT 'daily',
                delay_seconds SMALLINT UNSIGNED NOT NULL DEFAULT 4,
                starts_at DATETIME NULL,
                ends_at DATETIME NULL,
                active TINYINT(1) NOT NULL DEFAULT 0,
                priority INT NOT NULL DEFAULT 0,
                views INT UNSIGNED NOT NULL DEFAULT 0,
                clicks INT UNSIGNED NOT NULL DEFAULT 0,
                closes INT UNSIGNED NOT NULL DEFAULT 0,
                created_by INT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
                INDEX (active, starts_at, ends_at),
                FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL)");
        }
        if (!Schema::hasTable('promotion_daily')) {
            DB::statement("CREATE TABLE promotion_daily (
                promotion_id INT NOT NULL,
                day DATE NOT NULL,
                views INT UNSIGNED NOT NULL DEFAULT 0,
                clicks INT UNSIGNED NOT NULL DEFAULT 0,
                closes INT UNSIGNED NOT NULL DEFAULT 0,
                PRIMARY KEY (promotion_id, day),
                FOREIGN KEY (promotion_id) REFERENCES promotions(id) ON DELETE CASCADE)");
        }
        if (!Schema::hasColumn('leads', 'lead_type')) {
            DB::statement("ALTER TABLE leads ADD lead_type ENUM('buyer','owner') NOT NULL DEFAULT 'buyer' AFTER interest, ADD details TEXT NULL AFTER message, ADD INDEX idx_lead_type (lead_type)");
            DB::statement("UPDATE leads SET lead_type = 'owner' WHERE interest IN ('Listing my property', 'Property management')");
        }
    }

    public function down(): void
    {
        DB::statement('DROP TABLE IF EXISTS notifications');
        DB::statement('DROP TABLE IF EXISTS notification_campaigns');
        DB::statement('DROP TABLE IF EXISTS promotion_daily');
        DB::statement('DROP TABLE IF EXISTS promotions');
        if (Schema::hasColumn('leads', 'lead_type')) DB::statement('ALTER TABLE leads DROP INDEX idx_lead_type, DROP COLUMN lead_type, DROP COLUMN details');
    }
};
