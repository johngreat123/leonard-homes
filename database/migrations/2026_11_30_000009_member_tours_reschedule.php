<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * "My booked tours" for members + staff rescheduling.
 *   booked_by        member who booked the tour (member_id stays = owner of the listing)
 *   prev_tour_date / prev_time_slot / rescheduled_at / reschedule_count / reschedule_reason
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('tour_bookings', 'booked_by')) {
            DB::statement('ALTER TABLE tour_bookings
                ADD booked_by INT NULL AFTER member_id,
                ADD prev_tour_date DATE NULL AFTER time_slot,
                ADD prev_time_slot VARCHAR(20) NULL AFTER prev_tour_date,
                ADD rescheduled_at TIMESTAMP NULL DEFAULT NULL AFTER prev_time_slot,
                ADD reschedule_count TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER rescheduled_at,
                ADD reschedule_reason VARCHAR(255) NULL AFTER reschedule_count,
                ADD INDEX idx_booked_by (booked_by),
                ADD CONSTRAINT fk_tour_booked_by FOREIGN KEY (booked_by) REFERENCES members(id) ON DELETE SET NULL');
        }
        // Buyers / tenants can now have an account (to track their tours)
        DB::statement("ALTER TABLE members MODIFY type ENUM('owner','agent','developer','buyer') NOT NULL DEFAULT 'owner'");
    }

    public function down(): void
    {
        if (Schema::hasColumn('tour_bookings', 'booked_by')) {
            DB::statement('ALTER TABLE tour_bookings DROP FOREIGN KEY fk_tour_booked_by');
            DB::statement('ALTER TABLE tour_bookings DROP INDEX idx_booked_by, DROP COLUMN booked_by, DROP COLUMN prev_tour_date, DROP COLUMN prev_time_slot,
                DROP COLUMN rescheduled_at, DROP COLUMN reschedule_count, DROP COLUMN reschedule_reason');
        }
    }
};
