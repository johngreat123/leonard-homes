<?php

namespace App\Http\Controllers;

use App\Support\Realtime;
use App\Support\SessionPeek;
use App\Support\Settings;
use App\Support\TourPayments;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Tour booking fee, paid online with Paystack (Mobile Money: MTN, Telecel, AirtelTigo, or card) in GHS.
 * All the payment rules live in App\Support\TourPayments; this controller is the public HTTP side:
 *   POST api/tours/{id}/pay              open a checkout (also api/tour/{id}/pay)        10/min per IP
 *   GET  api/tours/payment/verify        the return page asks for the result           10/min per IP
 *   POST api/tour/{id}/pay-later         switch to paying on arrival
 *   POST api/payments/paystack/webhook   signed by Paystack (also api/paystack/webhook)
 *   GET  tour/receipt/{id}               printable receipt (signed link, 30 days)
 * Who may pay a booking: the browser that booked it (session) or the signed-in member who owns it.
 */
class PaymentController extends Controller
{
    /** Kept for older callers. */
    public static function ready(): bool { return TourPayments::ready(); }
    public static function secret(): string { return TourPayments::secret(); }
    public static function status(): array { return TourPayments::status(); }

    /** What the return page / booking form needs (no personal data beyond the booking itself). */
    private function summary(object $t, Request $r, ?object $p = null): array
    {
        $p ??= $t->payment_ref ? DB::table('tour_payments')->where('reference', $t->payment_ref)->first() : null;
        $paid = $t->payment_status === 'paid';
        $pes = TourPayments::pesewas($t);
        return [
            'id' => (int) $t->id, 'ref' => 'T' . $t->id, 'property' => $t->property_title, 'when' => LeadController::when($t),
            'fee' => $pes > 0 ? $pes / 100 : null, 'amount' => $pes > 0 ? TourPayments::ghs($pes) : null, 'currency' => $t->currency ?? 'GHS',
            'payment_option' => $t->payment_option, 'payment_status' => $t->payment_status, 'paid' => $paid,
            'reference' => $p->reference ?? null, 'attempt_status' => $p->status ?? null,
            'paid_at' => $paid ? $t->paid_at : null, 'channel' => $paid ? TourPayments::channelLabel($p->channel ?? null) : null,
            'receipt_url' => $paid ? TourPayments::receiptUrl($t) : null,
            'video' => $t->tour_type === 'video', 'mine' => $this->owns($r, $t),
            'can_pay_online' => TourPayments::ready() && !TourPayments::refuse($t),
            'whatsapp' => LeadController::whatsapp($t),
        ];
    }

    /** Booked in this browser, or booked by the member signed in here. */
    private function owns(Request $r, object $t): bool
    {
        if (in_array((int) $t->id, array_map('intval', (array) $r->session()->get('my_tours', [])), true)) return true;
        $m = SessionPeek::member($r);
        return $m && $t->booked_by && (int) $t->booked_by === (int) $m->id;
    }

    /** GET api/tours/payment/verify?reference=...  (also GET api/tour/payment) */
    public function verify(Request $r)
    {
        $this->throttle('payverify:' . $r->ip(), 10, 60, 'Too many checks. Please wait a minute and refresh.');
        $ref = (string) $r->query('reference', $r->query('trxref', ''));
        if (!preg_match(TourPayments::REF_RE, $ref)) $this->fail('Payment not found.', 404);
        try {
            $p = TourPayments::verify($ref);
        } catch (\Throwable $e) {
            report($e);
            $p = DB::table('tour_payments')->where('reference', $ref)->first();
        }
        if (!$p) {
            // Older bookings (before tour_payments) kept the reference on the booking only
            $t = DB::table('tour_bookings')->where('payment_ref', $ref)->first() ?? $this->fail('Payment not found.', 404);
            return response()->json($this->summary($t, $r));
        }
        $t = DB::table('tour_bookings')->where('id', $p->tour_booking_id)->first() ?? $this->fail('Payment not found.', 404);
        return response()->json($this->summary($t, $r, $p));
    }

    /** POST api/tours/{id}/pay   open (or re-open) the Paystack checkout for this booking's stored amount */
    public function pay(Request $r, int $id)
    {
        $this->throttle('paystart:' . $r->ip(), 10, 60, 'Too many attempts. Please wait a minute and try again.');
        $t = DB::table('tour_bookings')->where('id', $id)->first();
        if (!$t || !$this->owns($r, $t)) $this->fail('Booking not found. If you booked on another device, sign in or call us.', 404);
        if (!$t->email && ($m = SessionPeek::member($r)) && (int) $t->booked_by === (int) $m->id && $m->email) {
            DB::table('tour_bookings')->where('id', $id)->update(['email' => $m->email]);
            $t->email = $m->email;
        }
        // The amount always comes from the booking; anything the browser sends is ignored
        try { return response()->json(TourPayments::initialize($t)); }
        catch (\RuntimeException $e) { $this->fail($e->getMessage(), 422); }
    }

    /** POST api/tour/{id}/pay-later   switch to paying on arrival */
    public function later(Request $r, int $id)
    {
        $this->throttle('paylater:' . $r->ip(), 10, 60);
        $t = DB::table('tour_bookings')->where('id', $id)->first();
        if (!$t || !$this->owns($r, $t)) $this->fail('Booking not found.', 404);
        if ($why = TourPayments::refuse($t)) $this->fail($why, 422);
        if ($t->tour_type === 'video') $this->fail('Video call tours are paid before the call. Please try paying again or message us on WhatsApp.', 422);
        if (!TourPayments::fee()['pay_arrival']) $this->fail('Paying on arrival is not available at the moment. Please pay online or message us on WhatsApp.', 422);
        DB::transaction(function () use ($t, $id) {
            if ($why = \App\Support\TourCapacity::reclaim($t)) $this->fail($why, 422);
            DB::table('tour_bookings')->where('id', $id)->update(['payment_option' => 'pay_on_arrival', 'payment_status' => 'unpaid']);
        });
        $t = DB::table('tour_bookings')->where('id', $id)->first();
        Realtime::staff('tours', ['action' => 'updated', 'id' => $id, 'row' => $t, 'assigned_to' => $t->assigned_to]);
        return response()->json($this->summary($t, $r));
    }

    /** GET on the webhook address (someone opened it in a browser): say what it is. Reveals nothing about the keys. */
    public function webhookInfo()
    {
        return response()->json([
            'ok' => true,
            'endpoint' => 'Paystack webhook',
            'message' => 'This address is working. Paystack sends payment notifications here with POST requests; opening it in a browser does nothing.',
            'accepts' => 'POST with Paystack-Signature or X-Paystack-Signature',
        ])->header('Cache-Control', 'no-store');
    }

    /** POST api/payments/paystack/webhook   no session, no CSRF: the signature is the proof */
    public function webhook(Request $r)
    {
        if (!TourPayments::webhookValid($r)) return response('', 401);
        $e = json_decode($r->getContent(), true) ?: [];
        if (($e['event'] ?? '') === 'charge.success') {
            $ref = (string) ($e['data']['reference'] ?? '');
            // Same check as the return page: ask Paystack, compare amount + currency (the webhook body alone is never trusted)
            if (preg_match(TourPayments::REF_RE, $ref)) {
                try { TourPayments::verify($ref); }
                catch (\Throwable $ex) { report($ex); return response('', 500); }   // Paystack retries later
            }
        }
        return response('', 200);
    }

    /** GET tour/receipt/{id}?expires=..&signature=..   printable receipt */
    public function receipt(int $id)
    {
        $t = DB::table('tour_bookings')->where('id', $id)->first();
        abort_if(!$t || $t->payment_status !== 'paid' && $t->payment_status !== 'refunded', 404);
        $p = DB::table('tour_payments')->where('tour_booking_id', $id)->whereIn('status', ['paid', 'refunded'])->orderByRaw("status = 'paid' DESC")->orderByDesc('id')->first();
        $s = Settings::all();
        return response()->view('receipt', [
            't' => $t, 'p' => $p, 'amount' => TourPayments::ghs($p ? (int) $p->amount_pesewas : TourPayments::pesewas($t)),
            'channel' => TourPayments::channelLabel($p->channel ?? null), 'when' => LeadController::when($t),
            'logo' => self::img($s['logo'] ?? null) ?: 'https://leonardshomes.com/wp-content/uploads/2022/01/leonards-homes.png', 'company' => $s['company_name'] ?? 'Leonards Homes',
            'phone' => $s['phone1'] ?? '', 'email' => $s['email'] ?? '', 'address' => $s['address'] ?? '',
            'scam' => TourPayments::scamLine(),
        ])->header('Cache-Control', 'private, no-store')->header('X-Robots-Tag', 'noindex');
    }
}
