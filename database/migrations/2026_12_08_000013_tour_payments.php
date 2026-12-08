<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Paid tour bookings (Paystack):
 *  - every booking keeps its OWN fee in pesewas + currency (changing the fee later never changes it)
 *  - tour_payments: one row per payment attempt (Paystack checkout or staff entry); at most one 'paid' per booking
 *  - payment_status gains 'pending' (checkout opened, not confirmed yet)
 *  - activity_log.details: "old -> new" text for settings changes and payment notes
 *  - fee options: "Pay now" / "Pay on arrival" switches
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('tour_bookings', 'fee_amount_pesewas')) {
            DB::statement("ALTER TABLE tour_bookings
                ADD fee_amount_pesewas INT UNSIGNED NULL AFTER fee_amount,
                ADD currency CHAR(3) NOT NULL DEFAULT 'GHS' AFTER fee_amount_pesewas");
            DB::statement('UPDATE tour_bookings SET fee_amount_pesewas = ROUND(fee_amount * 100) WHERE fee_amount IS NOT NULL');
        }
        DB::statement("ALTER TABLE tour_bookings MODIFY payment_status
            ENUM('not_required','unpaid','pending','paid','failed','refunded','waived') NOT NULL DEFAULT 'not_required'");

        if (!Schema::hasTable('tour_payments')) {
            DB::statement("CREATE TABLE tour_payments (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                tour_booking_id INT NOT NULL,
                reference VARCHAR(80) NOT NULL,
                amount_pesewas INT UNSIGNED NOT NULL,
                currency CHAR(3) NOT NULL DEFAULT 'GHS',
                status ENUM('pending','paid','failed','refunded','waived','duplicate') NOT NULL DEFAULT 'pending',
                channel VARCHAR(30) NULL,
                paystack_transaction_id BIGINT UNSIGNED NULL,
                paid_at TIMESTAMP NULL,
                customer_email VARCHAR(150) NULL,
                note VARCHAR(500) NULL,
                recorded_by INT NULL,
                raw_response LONGTEXT NULL CHECK (raw_response IS NULL OR JSON_VALID(raw_response)),
                created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
                paid_guard INT AS (IF(status = 'paid', tour_booking_id, NULL)) STORED,
                UNIQUE KEY tour_payments_reference (reference),
                UNIQUE KEY tour_payments_one_paid (paid_guard),
                KEY tour_payments_booking (tour_booking_id, status),
                KEY tour_payments_paid_at (paid_at),
                CONSTRAINT fk_tour_payments_booking FOREIGN KEY (tour_booking_id) REFERENCES tour_bookings(id) ON DELETE CASCADE,
                CONSTRAINT fk_tour_payments_user FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

            // Earlier online payments (one reference per booking) become the first attempt
            foreach (DB::table('tour_bookings')->whereNotNull('payment_ref')->get() as $t) {
                DB::table('tour_payments')->insert([
                    'tour_booking_id' => $t->id, 'reference' => $t->payment_ref,
                    'amount_pesewas' => (int) ($t->fee_amount_pesewas ?? round(((float) $t->fee_amount) * 100)), 'currency' => 'GHS',
                    'status' => $t->payment_status === 'paid' ? 'paid' : ($t->payment_status === 'failed' ? 'failed' : 'pending'),
                    'channel' => $t->payment_method ? str_replace(' ', '_', $t->payment_method) : null,
                    'paid_at' => $t->payment_status === 'paid' ? $t->paid_at : null, 'customer_email' => $t->email, 'created_at' => $t->created_at,
                ]);
            }
        }

        if (!Schema::hasColumn('activity_log', 'details')) DB::statement('ALTER TABLE activity_log ADD details VARCHAR(500) NULL AFTER entity_id');

        foreach (['tour_fee_pay_now' => '1', 'tour_fee_pay_arrival' => '1'] as $k => $v) {
            if (!DB::table('settings')->where('key_name', $k)->exists()) DB::table('settings')->insert(['key_name' => $k, 'value' => $v]);
        }
        \Illuminate\Support\Facades\Cache::forget('lh_settings');
    }

    public function down(): void
    {
        Schema::dropIfExists('tour_payments');
        DB::table('tour_bookings')->where('payment_status', 'pending')->update(['payment_status' => 'unpaid']);
        DB::statement("ALTER TABLE tour_bookings MODIFY payment_status
            ENUM('not_required','unpaid','paid','failed','refunded','waived') NOT NULL DEFAULT 'not_required'");
        if (Schema::hasColumn('tour_bookings', 'fee_amount_pesewas')) DB::statement('ALTER TABLE tour_bookings DROP fee_amount_pesewas, DROP currency');
        if (Schema::hasColumn('activity_log', 'details')) DB::statement('ALTER TABLE activity_log DROP details');
        DB::table('settings')->whereIn('key_name', ['tour_fee_pay_now', 'tour_fee_pay_arrival'])->delete();
    }
};
