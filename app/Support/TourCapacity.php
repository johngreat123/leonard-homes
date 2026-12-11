<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Tour capacity: at most N tours per day and M per time slot (settings tour_max_per_day / tour_max_per_slot,
 * 0 = no limit). Every booking except cancelled ones holds its place, with one exception: a "Pay now" booking
 * whose online fee is still not paid HOLD_MINUTES after the last attempt gives its place back (see released()).
 */
class TourCapacity
{
    public const MAX = 200;
    /** How long an unpaid "Pay now" booking keeps its slot, counted from the booking or the latest payment attempt. */
    public const HOLD_MINUTES = 30;
    private const COLS = ['id', 'tour_date', 'time_slot', 'status', 'payment_option', 'payment_status', 'created_at'];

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
     * Which of these bookings no longer hold their slot. The booking itself is not changed or cancelled.
     * Released only when ALL are true: still "requested" (staff have not confirmed it), an online payment was started,
     * nothing is paid, Paystack has answered for every attempt (none "pending"), staff have not touched the fee,
     * and HOLD_MINUTES have passed since the last attempt.
     * @return int[] booking ids
     */
    private static function released($rows, bool $lock = false): array
    {
        $cut = now()->subMinutes(self::HOLD_MINUTES)->toDateTimeString();
        $ids = $rows->filter(fn ($b) => $b->status === 'requested' && $b->payment_option === 'pay_now'
            && in_array($b->payment_status, ['unpaid', 'pending', 'failed'], true) && (string) $b->created_at <= $cut)->pluck('id');
        if ($ids->isEmpty()) return [];
        $q = DB::table('tour_payments')->whereIn('tour_booking_id', $ids);
        if ($lock) $q->sharedLock();   // a locking read sees attempts committed while we waited for the date's lock
        return $q->get(['tour_booking_id', 'status', 'recorded_by', 'created_at'])->groupBy('tour_booking_id')
            ->filter(fn ($tries) => $tries->every(fn ($p) => $p->status === 'failed' && !$p->recorded_by && (string) $p->created_at <= $cut))
            ->keys()->map(fn ($id) => (int) $id)->all();
    }

    /**
     * Final check before a slot is given back: ask Paystack about unpaid attempts whose hold has run out, so a
     * payment we were never told about (e.g. the customer closed the page) is recorded instead of losing the slot.
     * An attempt Paystack can't answer for stays "pending" and keeps its slot.
     */
    public static function checkExpired(?string $date = null): void
    {
        $lim = self::limits();
        if (!$lim['day'] && !$lim['slot']) return;
        $refs = DB::table('tour_payments as p')->join('tour_bookings as t', 't.id', '=', 'p.tour_booking_id')
            ->where('p.status', 'pending')->whereNull('p.recorded_by')
            ->where('p.created_at', '<=', now()->subMinutes(self::HOLD_MINUTES)->toDateTimeString())
            ->where('t.status', 'requested')->where('t.payment_option', 'pay_now')
            ->where('t.tour_date', $date ? '=' : '>=', $date ?? now()->toDateString())
            ->orderBy('p.id')->limit(10)->pluck('p.reference');
        foreach ($refs as $ref) {
            try { TourPayments::verify($ref, 6); }
            catch (\Throwable $e) { report($e); return; }   // Paystack can't be reached: keep the holds, try again later
        }
    }

    /** checkExpired() at most once a minute: keeps slots moving even when the scheduler is not set up. */
    public static function checkExpiredSoon(): void
    {
        if (Cache::add('lh_tour_holds', 1, 60)) self::checkExpired();
    }

    /**
     * Before an unpaid booking is paid or switched to "on arrival": if its slot was given back, is it still free?
     * Call inside a transaction. Returns an error message, or null.
     */
    public static function reclaim(object $t): ?string
    {
        $row = self::active()->where('tour_date', $t->tour_date)->lockForUpdate()->get(self::COLS)->where('id', (int) $t->id);
        if (!self::released($row, true) || !self::refuse($t->tour_date, $t->time_slot, (int) $t->id)) return null;
        return 'This time is no longer held for you: the booking fee was not paid within ' . self::HOLD_MINUTES
            . ' minutes and the slot has been booked. Nothing was charged. Please book another time.';
    }

    /** More bookings than places on this booking's slot or day (a late payment after the slot was given to someone else). */
    public static function over(object $t): bool
    {
        $lim = self::limits();
        $rows = self::active()->where('tour_date', $t->tour_date)->get(self::COLS);
        $rows = $rows->whereNotIn('id', self::released($rows));
        return ($lim['day'] && $rows->count() > $lim['day'])
            || ($lim['slot'] && $rows->where('time_slot', $t->time_slot)->count() > $lim['slot']);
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
        $rows = self::active()->whereBetween('tour_date', [$from, $to])->get(self::COLS);
        $rows = $rows->whereNotIn('id', self::released($rows));
        $day = []; $slots = [];
        foreach ($rows->groupBy(fn ($r) => substr((string) $r->tour_date, 0, 10)) as $d => $list) {
            $day[$d] = $list->count();
            if ($lim['slot']) foreach ($list->countBy('time_slot') as $slot => $n) if ($n >= $lim['slot']) $slots[$d][] = (string) $slot;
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
        $rows = $q->lockForUpdate()->get(self::COLS);
        $taken = $rows->whereNotIn('id', self::released($rows, true))->pluck('time_slot');
        if ($lim['day'] && $taken->count() >= $lim['day']) return 'That day is fully booked. Please choose another date.';
        if ($lim['slot'] && $taken->filter(fn ($s) => $s === $slot)->count() >= $lim['slot']) return "The $slot slot is fully booked on that day. Please choose another time.";
        return null;
    }
}
