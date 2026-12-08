<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

class Activity
{
    /** $details: short "what changed" text (e.g. "Tour fee GH₵ 100.00 -> GH₵ 1.00"), never secrets. */
    public static function log(?int $userId, string $action, string $entity, ?int $id = null, ?string $details = null): void
    {
        $row = ['user_id' => $userId, 'action' => substr($action, 0, 30), 'entity' => substr($entity, 0, 40), 'entity_id' => $id];
        if ($details !== null && $details !== '') $row['details'] = mb_substr($details, 0, 500);
        DB::table('activity_log')->insert($row);
    }
}
