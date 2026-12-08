<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Property handler: the Leonards Homes staff member responsible for a property.
 * Enquiries and tour requests for it go straight to the handler; the handler (the company)
 * is the one who contacts the owner. Owners never receive buyers' details.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('properties', 'handler_id')) {
            DB::statement('ALTER TABLE properties ADD handler_id INT NULL AFTER member_id, ADD INDEX idx_handler (handler_id),
                ADD CONSTRAINT fk_property_handler FOREIGN KEY (handler_id) REFERENCES users(id) ON DELETE SET NULL');
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('properties', 'handler_id')) {
            DB::statement('ALTER TABLE properties DROP FOREIGN KEY fk_property_handler');
            DB::statement('ALTER TABLE properties DROP INDEX idx_handler, DROP COLUMN handler_id');
        }
    }
};
