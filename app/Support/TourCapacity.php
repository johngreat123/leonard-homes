<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Tour capacity: at most N tours per day and M per time slot (settings tour_max_per_day / tour_max_per_slot,
 * 0 = no limit). Every booking except cancelled ones holds its place.
 */
class TourCapacity
{
    public const MAX = 200;

    /** @return array{day:int, slot:int} */
    public static function limits(): array
    {
        $s = Settings::all();
        return ['day' => max(0, min(self::MAX, (int) ($s['tour_max_per_day'] ?? 0))),
                'slot' => max(0, min(self::MAX, (int) ($s['tour_max_per_slot'] ?? 0)))];
    }

    private static function active()
    {
        return DB::table('tour_bookings')->where('status', '!=', 'cancelled');
    }

    /**
     * Full days and full slots between two dates (Y-m-d). Only "full" flags are public, never other people's bookings.
     * @return array{limits: array, full_days: string[], full_slots: array<string,string[]>}
     */
    public static function availability(string $from, string $to): array
    {
        $lim = self::limits();
        $out = ['limits' => $lim, 'full_days' => [], 'full_slots' => (object) []];
        if (!$lim['day'] && !$lim['slot']) return $out;
        $rows = self::active()->whereBetween('tour_date', [$from, $to])
            ->groupBy('tour_date', 'time_slot')->get(['tour_date', 'time_slot', DB::raw('COUNT(*) AS n')]);
        $day = []; $slots = [];
        foreach ($rows as $r) {
            $d = substr((string) $r->tour_date, 0, 10);
            $day[$d] = ($day[$d] ?? 0) + (int) $r->n;
            if ($lim['slot'] && (int) $r->n >= $lim['slot']) $slots[$d][] = $r->time_slot;
        }
        if ($lim['day']) foreach ($day as $d => $n) if ($n >= $lim['day']) $out['full_days'][] = $d;
        $out['full_slots'] = (object) $slots;
        return $out;
    }

    /**
     * Refuse when the day or the slot is full. Call INSIDE the transaction that inserts the booking:
     * the date's rows are locked so two visitors can't take the last place at the same time.
     * Returns an error message, or null when there is room.
     */
    public static function refuse(string $date, string $slot, ?int $ignoreId = null): ?string
    {
        $lim = self::limits();
        if (!$lim['day'] && !$lim['slot']) return null;
        $q = self::active()->where('tour_date', $date);
        if ($ignoreId) $q->where('id', '!=', $ignoreId);
        $taken = $q->lockForUpdate()->pluck('time_slot');
        if ($lim['day'] && $taken->count() >= $lim['day']) return 'That day is fully booked. Please choose another date.';
        if ($lim['slot'] && $taken->filter(fn ($s) => $s === $slot)->count() >= $lim['slot']) return "The $slot slot is fully booked on that day. Please choose another time.";
        return null;
    }
}
