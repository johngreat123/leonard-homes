<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Controllers\LeadController;
use App\Support\Activity;
use App\Support\Perms;
use App\Support\Realtime;
use App\Support\TourPayments;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * POST api/admin/tours/{id}/reschedule  {tour_date, time_slot, reason?, confirm?}
 * Moves a tour to a new date/time, keeps the old one, tells the team, the customer's account (if any)
 * and returns a ready WhatsApp message for the customer.
 */
class TourController extends Controller
{
    public function reschedule(Request $r, int $id)
    {
        $u = $this->staff();
        $t = DB::table('tour_bookings')->where('id', $id)->first() ?? $this->fail('Tour not found.', 404);
        if (Perms::isAgent($u) && (int) $t->assigned_to !== (int) $u->id) $this->fail('Agents can only reschedule tours assigned to them.', 403);
        if ($t->status === 'completed') $this->fail('This tour has already taken place.', 422);

        $d = $r->validate([
            'tour_date' => ['required', 'date_format:Y-m-d'],
            'time_slot' => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'reason'    => ['nullable', 'string', 'max:255'],
        ], ['tour_date.*' => 'Please choose the new date.', 'time_slot.*' => 'Please choose the new time (e.g. 14:00).']);
        $tz = new \DateTimeZone(config('app.timezone'));
        $when = \DateTimeImmutable::createFromFormat('!Y-m-d H:i', $d['tour_date'] . ' ' . $d['time_slot'], $tz);
        if (!$when || $when < new \DateTimeImmutable('now', $tz)) $this->fail('Please choose a date and time in the future.', 422);
        if ($d['tour_date'] === $t->tour_date && $d['time_slot'] === $t->time_slot) $this->fail('That is the current date and time.', 422);

        $reason = trim(strip_tags((string) ($d['reason'] ?? ''))) ?: null;
        $status = $r->boolean('confirm', true) ? 'confirmed' : (in_array($t->status, ['cancelled', 'no_show'], true) ? 'requested' : $t->status);
        DB::table('tour_bookings')->where('id', $id)->update([
            'prev_tour_date' => $t->tour_date, 'prev_time_slot' => $t->time_slot,
            'tour_date' => $d['tour_date'], 'time_slot' => $d['time_slot'], 'status' => $status,
            'rescheduled_at' => now(), 'reschedule_count' => min(255, (int) $t->reschedule_count + 1), 'reschedule_reason' => $reason,
        ]);
        Activity::log((int) $u->id, 'reschedule', 'tours', $id);

        $row = DB::table('tour_bookings as t')->leftJoin('users as u', 'u.id', '=', 't.assigned_to')->where('t.id', $id)->select('t.*', 'u.name as assigned_name')->first();
        $new = LeadController::when($row);
        Realtime::staff('tours', ['action' => 'updated', 'id' => $id, 'row' => $row, 'assigned_to' => $row->assigned_to,
            'toast' => "Tour #T$id ({$row->name}) moved to {$row->tour_date} {$row->time_slot}"]);
        if ($row->assigned_to && (int) $row->assigned_to !== (int) $u->id) {
            Realtime::publish('tours', ['action' => 'rescheduled', 'id' => $id, 'row' => $row, 'assigned_to' => $row->assigned_to,
                'toast' => "Your tour #T$id with {$row->name} was moved to {$row->tour_date} {$row->time_slot}"], 'user', $row->assigned_to);
        }
        if ($row->booked_by) {
            Realtime::member((int) $row->booked_by, 'tours', ['action' => 'rescheduled', 'id' => $id,
                'toast' => "Your tour of {$row->property_title} was moved to $new"]);
        }

        $phone = preg_replace('/\D/', '', (string) $row->phone);
        if (str_starts_with($phone, '0')) $phone = '233' . substr($phone, 1);
        $msg = "Hello {$row->name}, this is Leonards Homes. Your " . ($row->tour_type === 'video' ? 'video call tour' : 'tour')
            . " of \"{$row->property_title}\" (ref #T$id) has been moved to $new." . ($reason ? " Reason: $reason." : '')
            . ' Please reply to confirm this works for you.';
        return response()->json(['ok' => true, 'row' => $row, 'when' => $new, 'whatsapp' => "https://wa.me/$phone?text=" . rawurlencode($msg)]);
    }

    /* ---------------- Booking fee (payments) ---------------- */

    private function tourFor(int $id, bool $write = false): object
    {
        $u = $this->staff();
        $t = DB::table('tour_bookings')->where('id', $id)->first() ?? $this->fail('Tour not found.', 404);
        if (Perms::isAgent($u) && (int) $t->assigned_to !== (int) $u->id) {
            $this->fail($write ? 'Agents can only record payments for tours assigned to them.' : 'Tour not found.', $write ? 403 : 404);
        }
        return $t;
    }

    /** GET api/admin/tours/{id}/payments   every attempt (reference, channel, time, who recorded it) */
    public function payments(int $id)
    {
        $t = $this->tourFor($id);
        return response()->json(['rows' => TourPayments::history($id), 'paystack' => TourPayments::ready(),
            'receipt_url' => in_array($t->payment_status, ['paid', 'refunded'], true) ? TourPayments::receiptUrl($t) : null]);
    }

    /** POST api/admin/tours/{id}/payment  {status: paid|waived|refunded|unpaid, note}   note required, logged */
    public function setPayment(Request $r, int $id)
    {
        $u = $this->staff();
        $this->throttle('tourpay:' . $u->id, 30, 600);
        $t = $this->tourFor($id, true);
        $status = (string) $r->input('status');
        $note = trim(strip_tags((string) $r->input('note')));
        if (mb_strlen($note) < 3) $this->fail('Please add a note (e.g. "Cash received by Ama at the property").', 422);
        try { $row = TourPayments::staffSet($t, $status, mb_substr($note, 0, 400), $u); }
        catch (\InvalidArgumentException $e) { $this->fail($e->getMessage(), 422); }
        return response()->json(['ok' => true, 'row' => $row, 'rows' => TourPayments::history($id)]);
    }

    /**
     * GET api/admin/tours/payments?status=&from=&to=&q=&page=   Payments page: every attempt + totals for the range.
     * Agents only see payments for tours assigned to them. Card / phone details are already masked in raw_response.
     */
    public function paymentList(Request $r)
    {
        $u = $this->staff();
        $d = fn ($k) => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $r->query($k)) ? $r->query($k) : null;
        $from = $d('from') ?? now()->startOfMonth()->toDateString();
        $to = $d('to') ?? now()->toDateString();
        if ($from > $to) [$from, $to] = [$to, $from];
        $status = (string) $r->query('status');
        $q = trim(mb_substr((string) $r->query('q'), 0, 80));
        $per = 50;
        $page = max(1, (int) $r->query('page', 1));

        $base = fn () => DB::table('tour_payments as p')->join('tour_bookings as t', 't.id', '=', 'p.tour_booking_id')
            ->when(Perms::isAgent($u), fn ($x) => $x->where('t.assigned_to', $u->id))
            ->whereBetween(DB::raw('DATE(COALESCE(p.paid_at, p.created_at))'), [$from, $to]);

        // Totals for the whole range (not affected by the status tab or search)
        $sum = $base()->groupBy('p.status')->get(['p.status', DB::raw('COUNT(*) AS n'), DB::raw('COALESCE(SUM(p.amount_pesewas),0) AS amt')])->keyBy('status');
        $n = fn ($s) => (int) ($sum[$s]->n ?? 0);
        $amt = fn ($s) => (int) ($sum[$s]->amt ?? 0);

        $list = $base()->leftJoin('users as u', 'u.id', '=', 'p.recorded_by')
            ->when(in_array($status, ['paid', 'pending', 'failed', 'refunded', 'waived', 'duplicate'], true), fn ($x) => $x->where('p.status', $status))
            ->when($q !== '', function ($x) use ($q) {
                $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q) . '%';
                $id = preg_match('/^#?T?(\d+)$/i', $q, $m) ? (int) $m[1] : 0;
                $x->where(fn ($w) => $w->where('p.reference', 'like', $like)->orWhere('t.name', 'like', $like)->orWhere('t.phone', 'like', $like)
                    ->orWhere('t.property_title', 'like', $like)->orWhere('p.customer_email', 'like', $like)->orWhere('p.paystack_transaction_id', 'like', $like)
                    ->when($id, fn ($w) => $w->orWhere('t.id', $id)));
            });
        $total = (clone $list)->count();
        $rows = $list->orderByDesc(DB::raw('COALESCE(p.paid_at, p.created_at)'))->orderByDesc('p.id')->offset(($page - 1) * $per)->limit($per)
            ->get(['p.id', 'p.reference', 'p.status', 'p.channel', 'p.amount_pesewas', 'p.currency', 'p.paystack_transaction_id', 'p.paid_at', 'p.created_at',
                'p.note', 'p.customer_email', 'p.raw_response', 'u.name as recorded_by_name',
                't.id as booking_id', 't.name', 't.phone', 't.email', 't.property_title', 't.tour_date', 't.time_slot', 't.tour_type',
                't.payment_status', 't.payment_option', 't.fee_amount_pesewas', 't.fee_amount', 't.payment_method', 't.assigned_to'])
            ->map(function ($p) {
                $raw = json_decode((string) $p->raw_response, true) ?: [];
                unset($p->raw_response);
                $p->detail = $raw['card'] ?? $raw['phone'] ?? null;
                $p->gateway = $raw['gateway_response'] ?? null;
                $p->amount = TourPayments::ghs((int) $p->amount_pesewas);
                $p->channel_label = TourPayments::channelLabel($p->channel);
                return $p;
            });

        return response()->json([
            'rows' => $rows, 'total' => $total, 'page' => $page, 'pages' => max(1, (int) ceil($total / $per)), 'from' => $from, 'to' => $to,
            'totals' => [
                'collected' => TourPayments::ghs($amt('paid')), 'collected_n' => $n('paid'),
                'refunded' => TourPayments::ghs($amt('refunded')), 'refunded_n' => $n('refunded'),
                'pending_n' => $n('pending'), 'failed_n' => $n('failed') + $n('duplicate'), 'waived_n' => $n('waived'),
                'all_n' => array_sum(array_map(fn ($x) => (int) $x->n, $sum->all())),
            ],
            'paystack' => ['ready' => TourPayments::ready(), 'mode' => TourPayments::status()['mode'] ?? null],
        ]);
    }

    /** GET api/admin/tours/payments/export?from=YYYY-MM-DD&to=YYYY-MM-DD   CSV of payment attempts */
    public function exportPayments(Request $r)
    {
        $u = $this->staff();
        $from = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $r->query('from')) ? $r->query('from') : now()->startOfMonth()->toDateString();
        $to = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $r->query('to')) ? $r->query('to') : now()->toDateString();
        if ($from > $to) [$from, $to] = [$to, $from];
        $rows = DB::table('tour_payments as p')->join('tour_bookings as t', 't.id', '=', 'p.tour_booking_id')->leftJoin('users as u', 'u.id', '=', 'p.recorded_by')
            ->when(Perms::isAgent($u), fn ($q) => $q->where('t.assigned_to', $u->id))
            ->whereBetween(DB::raw('DATE(COALESCE(p.paid_at, p.created_at))'), [$from, $to])
            ->orderBy('p.id')->limit(20000)
            ->get(['p.created_at', 'p.paid_at', 'p.reference', 'p.status', 'p.channel', 'p.amount_pesewas', 'p.currency', 'p.paystack_transaction_id',
                'p.note', 'u.name as recorded_by', 't.id as booking', 't.name', 't.phone', 't.property_title', 't.tour_date', 't.time_slot']);
        Activity::log((int) $u->id, 'export', 'tour_payments', null, "Tour payments $from to $to (" . count($rows) . ' rows)');
        $cell = fn ($v) => preg_match('/^[=+\-@\t\r]/', (string) $v) ? "'" . $v : $v;   // no spreadsheet formulas
        return response()->streamDownload(function () use ($rows, $cell) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Created', 'Paid at', 'Reference', 'Status', 'Channel', 'Amount', 'Currency', 'Paystack ID', 'Booking', 'Customer', 'Phone', 'Property', 'Tour date', 'Time', 'Recorded by', 'Note']);
            foreach ($rows as $p) {
                fputcsv($out, array_map($cell, [$p->created_at, $p->paid_at, $p->reference, $p->status, TourPayments::channelLabel($p->channel), number_format($p->amount_pesewas / 100, 2, '.', ''),
                    $p->currency, $p->paystack_transaction_id, 'T' . $p->booking, $p->name, $p->phone, $p->property_title, $p->tour_date, $p->time_slot, $p->recorded_by, $p->note]));
            }
            fclose($out);
        }, "tour-payments-$from-to-$to.csv", ['Content-Type' => 'text/csv; charset=utf-8', 'Cache-Control' => 'private, no-store']);
    }
}
