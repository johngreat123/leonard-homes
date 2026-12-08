<?php

namespace App\Http\Controllers\Member;

use App\Http\Controllers\Controller;
use App\Http\Controllers\LeadController;
use App\Models\Member;
use App\Support\TourPayments;
use App\Support\Realtime;
use App\Support\SessionPeek;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * My booked tours (member area). Members only ever see tours they booked themselves (booked_by).
 *   GET  api/account/tours
 *   POST api/account/tours/{id}/cancel
 *   POST api/account/tours/{id}/pay
 */
class TourController extends Controller
{
    /** Tours booked on the website in this browser before signing in are added to the account. */
    public static function claim(Request $r, Member $m): int
    {
        $ids = SessionPeek::websiteTours($r);
        if (!$ids) return 0;
        return DB::table('tour_bookings')->whereIn('id', $ids)->whereNull('booked_by')->update(['booked_by' => $m->id]);
    }

    private function upcoming(object $t): bool
    {
        return in_array($t->status, ['requested', 'confirmed'], true) && ($t->tour_date . ' ' . $t->time_slot) >= now()->format('Y-m-d H:i');
    }

    private function wa(string $text): string
    {
        return 'https://wa.me/' . preg_replace('/\D/', '', (string) Settings::get('whatsapp', '')) . '?text=' . rawurlencode($text);
    }

    public function index(Request $r)
    {
        $m = $this->member();
        self::claim($r, $m);
        $rows = DB::table('tour_bookings as t')->leftJoin('users as u', 'u.id', '=', 't.assigned_to')
            ->leftJoin('properties as p', 'p.id', '=', 't.property_id')
            ->where('t.booked_by', $m->id)
            ->select('t.id', 't.property_id', 't.property_title', 't.tour_date', 't.time_slot', 't.tour_type', 't.status', 't.note',
                't.payment_option', 't.payment_status', 't.fee_amount', 't.fee_amount_pesewas', 't.currency', 't.paid_at', 't.payment_method', 't.email',
                't.prev_tour_date', 't.prev_time_slot', 't.rescheduled_at', 't.reschedule_reason', 't.created_at',
                'u.name as agent', 'p.image', 'p.location', 'p.review_status', 'p.status as property_status')
            ->orderByDesc('t.tour_date')->orderByDesc('t.time_slot')->limit(200)->get();

        // Cover photos (only for listings that are still on the website)
        $live = $rows->filter(fn ($t) => $t->property_id && $t->review_status === 'approved' && $t->property_status !== 'hidden');
        $imgs = DB::table('property_images')->whereIn('property_id', $live->pluck('property_id')->unique())
            ->orderByDesc('is_cover')->orderBy('sort_order')->get()->groupBy('property_id');
        $covers = $live->mapWithKeys(function ($t) use ($imgs) {
            $c = ($imgs[$t->property_id] ?? collect())->first();
            return [$t->property_id => ['cover_thumb' => Controller::img($c->thumb ?? $c->path ?? $t->image)]];
        });

        $payOnline = TourPayments::ready();
        $out = $rows->map(function ($t) use ($covers, $payOnline, $m) {
            $live = $covers->has($t->property_id);
            $up = $this->upcoming($t);
            $owes = in_array($t->payment_status, ['unpaid', 'pending', 'failed'], true);
            $pes = TourPayments::pesewas($t);
            return [
                'id' => (int) $t->id, 'ref' => 'T' . $t->id, 'property_id' => $live ? (int) $t->property_id : null,
                'property_title' => $t->property_title, 'location' => $live ? $t->location : null,
                'cover' => $live ? $covers[$t->property_id]['cover_thumb'] : null,
                'tour_date' => $t->tour_date, 'time_slot' => $t->time_slot, 'when' => LeadController::when($t),
                'tour_type' => $t->tour_type, 'status' => $t->status, 'note' => $t->note, 'agent' => $t->agent ? explode(' ', $t->agent)[0] : null,
                'payment_option' => $t->payment_option, 'payment_status' => $t->payment_status,
                'fee' => $pes > 0 ? $pes / 100 : null, 'amount' => $pes > 0 ? TourPayments::ghs($pes) : null, 'paid_at' => $t->paid_at,
                'paid_with' => $t->payment_status === 'paid' ? $t->payment_method : null,
                'receipt_url' => in_array($t->payment_status, ['paid', 'refunded'], true) ? TourPayments::receiptUrl($t) : null,
                'rescheduled' => $t->rescheduled_at ? ['from' => LeadController::when((object) ['tour_date' => $t->prev_tour_date, 'time_slot' => $t->prev_time_slot]),
                    'at' => $t->rescheduled_at, 'reason' => $t->reschedule_reason] : null,
                'upcoming' => $up, 'created_at' => $t->created_at,
                'can_cancel' => $up, 'can_pay' => $up && $owes && $payOnline && ($t->email || $m->email),
                'whatsapp_change' => $up ? $this->wa("Hello Leonards Homes, I would like to change the time of my tour of \"{$t->property_title}\" (ref #T{$t->id}), now booked for " . LeadController::when($t) . ". My name is {$m->name}. ") : null,
            ];
        });
        return response()->json(['rows' => $out, 'pay_online' => $payOnline]);
    }

    private function own(int $id): object
    {
        $t = DB::table('tour_bookings')->where('id', $id)->where('booked_by', $this->member()->id)->first();
        return $t ?? $this->fail('Tour not found.', 404);
    }

    public function cancel(Request $r, int $id)
    {
        $this->throttle('mtourcancel:' . $this->member()->id, 10, 600);
        $t = $this->own($id);
        if (!$this->upcoming($t)) $this->fail('This tour can no longer be cancelled here. Please call or WhatsApp us.', 422);
        DB::table('tour_bookings')->where('id', $id)->update(['status' => 'cancelled']);
        $row = DB::table('tour_bookings as t')->leftJoin('users as u', 'u.id', '=', 't.assigned_to')->where('t.id', $id)->select('t.*', 'u.name as assigned_name')->first();
        $paid = $t->payment_status === 'paid' ? ' (booking fee was paid: refund needed)' : '';
        Realtime::staff('tours', ['action' => 'updated', 'id' => $id, 'row' => $row, 'assigned_to' => $row->assigned_to,
            'toast' => "Tour #T$id cancelled by the customer: {$t->name}, {$t->tour_date} {$t->time_slot}$paid"]);
        if ($row->assigned_to) Realtime::publish('tours', ['action' => 'cancelled', 'id' => $id, 'row' => $row, 'assigned_to' => $row->assigned_to,
            'toast' => "Your tour #T$id ({$t->tour_date} {$t->time_slot}) was cancelled by the customer"], 'user', $row->assigned_to);
        return response()->json(['ok' => true, 'message' => $t->payment_status === 'paid'
            ? 'Tour cancelled. Our team will contact you about your booking fee.' : 'Tour cancelled.']);
    }

    public function pay(Request $r, int $id)
    {
        $this->throttle('mtourpay:' . $this->member()->id, 10, 60);
        $t = $this->own($id);   // 404 for anyone else's booking
        if (!$this->upcoming($t)) $this->fail('This tour is not upcoming.', 422);
        if ($why = TourPayments::refuse($t)) $this->fail($why, 422);
        if (!$t->email) {
            DB::table('tour_bookings')->where('id', $id)->update(['email' => $this->member()->email]);
            $t->email = $this->member()->email;
        }
        // Always the booking's stored amount
        try { return response()->json(['pay_url' => TourPayments::initialize($t)]); }
        catch (\RuntimeException $e) { $this->fail($e->getMessage(), 422); }
    }
}
