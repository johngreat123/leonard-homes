<?php

namespace App\Support;

use App\Http\Controllers\LeadController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

/**
 * Tour booking fee paid with Paystack (Mobile Money / card, GHS).
 *
 * Rules:
 *  - The SERVER decides the amount: each booking stores its own fee_amount_pesewas + currency when it is made,
 *    and every Paystack checkout uses exactly that stored amount (never a value from the browser).
 *  - A payment only counts after GET /transaction/verify/{reference} says status=success with the same amount,
 *    currency and reference as our pending row (return page and webhook use the same verify()).
 *  - markPaid() is idempotent: DB transaction + lockForUpdate, so the webhook and the return page arriving
 *    together count and notify once. A stored generated column also allows only one 'paid' row per booking.
 *  - Secret keys are stored encrypted (APP_KEY) and never returned to the browser, logs or pages.
 */
class TourPayments
{
    public const CURRENCY = 'GHS';
    public const API = 'https://api.paystack.co';
    /** New references: LHT-<booking id>-<10 random letters/digits>; older ones: LHT<id>-<10 hex>. */
    public const REF_RE = '/^LHT-?\d{1,10}-[A-Za-z0-9]{10}$/';
    public const MIN_FEE = 0.10;
    public const MAX_FEE = 10000;
    public const DEFAULT_FEE = 1.00;
    /** Statuses staff can set by hand (with a note). */
    public const STAFF_STATUS = ['paid', 'waived', 'refunded', 'unpaid'];

    /* ===================== Settings ===================== */

    /** Current fee settings (used for NEW bookings only). */
    public static function fee(): array
    {
        $s = Settings::all();
        $raw = $s['tour_fee_amount'] ?? '';
        $amount = $raw === '' || !is_numeric($raw) ? self::DEFAULT_FEE : round((float) $raw, 2);
        return [
            'enabled' => ($s['tour_fee_enabled'] ?? '0') === '1' && $amount > 0,
            'amount' => $amount,
            'pesewas' => (int) round($amount * 100),
            'pay_now' => ($s['tour_fee_pay_now'] ?? '1') !== '0',
            'pay_arrival' => ($s['tour_fee_pay_arrival'] ?? '1') !== '0',
            'note' => (string) ($s['tour_fee_note'] ?? ''),
        ];
    }

    public static function ghs(int $pesewas): string
    {
        return 'GH₵ ' . number_format($pesewas / 100, 2);
    }

    /** The amount stored on the booking (pesewas). Older rows only have the decimal column. */
    public static function pesewas(object $t): int
    {
        if (isset($t->fee_amount_pesewas) && $t->fee_amount_pesewas !== null) return (int) $t->fee_amount_pesewas;
        return (int) round(((float) ($t->fee_amount ?? 0)) * 100);
    }

    /* ===================== Keys ===================== */

    /** Decrypt a saved setting; null = nothing saved; false = saved but cannot be decrypted (APP_KEY changed). */
    private static function decrypt(string $key): string|false|null
    {
        $saved = (string) Settings::get($key, '');
        if ($saved === '') return null;
        try { return Crypt::decryptString($saved); } catch (\Throwable $e) { return false; }
    }

    public static function secret(): string
    {
        $k = self::decrypt('paystack_secret');
        return is_string($k) && $k !== '' ? $k : (string) config('services.paystack.secret', '');
    }

    public static function webhookSecret(): string
    {
        $k = self::decrypt('paystack_webhook_secret');
        return is_string($k) && $k !== '' ? $k : (string) config('services.paystack.webhook_secret', '');
    }

    public static function ready(): bool
    {
        return self::secret() !== '';
    }

    public static function mask(string $key): string
    {
        if ($key === '') return '';
        $prefix = preg_match('/^(sk|whsec)_(?:(live|test)_)?/', $key, $m) ? $m[0] : '';
        return $prefix . '••••' . substr($key, -4);
    }

    /** Safe description for the admin screen: never the key itself. */
    public static function status(): array
    {
        $key = self::secret();
        $wh = self::webhookSecret();
        return [
            'connected' => $key !== '',
            'source' => self::decrypt('paystack_secret') ? 'admin' : ($key !== '' ? 'env' : null),
            'mode' => $key === '' ? null : (str_starts_with($key, 'sk_live_') ? 'live' : 'test'),
            'masked' => self::mask($key), 'last4' => $key !== '' ? substr($key, -4) : null,
            'broken' => self::decrypt('paystack_secret') === false,
            'webhook_secret' => $wh !== '', 'webhook_masked' => self::mask($wh),
            'webhook_broken' => self::decrypt('paystack_webhook_secret') === false,
            'webhook_source' => self::decrypt('paystack_webhook_secret') ? 'admin' : ($wh !== '' ? 'env' : null),
            'updated_at' => Settings::get('paystack_updated_at'),
            'webhook' => url('/api/payments/paystack/webhook'), 'callback' => url('/tour/payment'),
        ];
    }

    /** Ask Paystack whether a secret key works (GET /balance). true = valid, false = rejected, null = Paystack unreachable. */
    public static function checkKey(string $key): ?bool
    {
        try {
            $res = Http::withToken($key)->acceptJson()->timeout(15)->get(self::API . '/balance');
        } catch (\Throwable $e) {
            return null;
        }
        if (in_array($res->status(), [401, 403], true)) return false;
        return $res->successful() && $res->json('status') ? true : null;
    }

    private static function http(int $timeout = 15)
    {
        return Http::withToken(self::secret())->acceptJson()->timeout($timeout)->baseUrl(self::API);
    }

    /* ===================== Checkout ===================== */

    /** Can this booking still be paid online? Returns an error message or null. */
    public static function refuse(object $t): ?string
    {
        if (in_array($t->status, ['cancelled', 'no_show', 'completed'], true)) return 'This tour is ' . str_replace('_', ' ', $t->status) . ', so there is nothing to pay.';
        return match ($t->payment_status) {
            'paid' => 'This booking is already paid. Thank you!',
            'waived' => 'The booking fee for this tour was waived.',
            'refunded' => 'The booking fee for this tour was refunded. Please contact us.',
            'not_required' => 'No booking fee is needed for this tour.',
            default => self::pesewas($t) <= 0 ? 'No booking fee is needed for this tour.' : null,
        };
    }

    /**
     * Start a Paystack payment for the booking's STORED amount.
     * access_code opens it in Paystack's popup on our page (resources/js/shared/paystack.js); pay_url is the same
     * checkout as a full page, used when the popup can't load.
     * @return array{pay_url: string, access_code: ?string, reference: string}
     */
    public static function initialize(object $t): array
    {
        if (!self::ready()) throw new \RuntimeException('Online payment is not available right now.');
        if ($why = self::refuse($t)) throw new \RuntimeException($why);
        if (!$t->email) throw new \RuntimeException('An email address is needed for online payment: your receipt is sent there.');

        $amount = self::pesewas($t);
        $currency = $t->currency ?? self::CURRENCY;
        $ref = 'LHT-' . $t->id . '-' . Str::random(10);
        // A new attempt holds the slot again, so first make sure it wasn't given to someone else meanwhile
        $pid = DB::transaction(function () use ($t, $ref, $amount, $currency) {
            if ($why = TourCapacity::reclaim($t)) throw new \RuntimeException($why);
            return DB::table('tour_payments')->insertGetId([
                'tour_booking_id' => $t->id, 'reference' => $ref, 'amount_pesewas' => $amount, 'currency' => $currency,
                'status' => 'pending', 'customer_email' => $t->email, 'created_at' => now(),
            ]);
        });
        try {
            $res = self::http()->post('/transaction/initialize', [
                'email' => $t->email, 'amount' => $amount, 'currency' => $currency, 'reference' => $ref,
                'callback_url' => url('/tour/payment'), 'channels' => ['mobile_money', 'card'],
                'metadata' => [
                    'tour_booking_id' => (int) $t->id, 'property_id' => $t->property_id ? (int) $t->property_id : null,
                    'cancel_action' => url('/tour/payment?reference=' . $ref),
                    'custom_fields' => [
                        ['display_name' => 'Tour', 'variable_name' => 'tour', 'value' => 'T' . $t->id . ' · ' . mb_substr((string) $t->property_title, 0, 80) . ' · ' . $t->tour_date . ' ' . $t->time_slot],
                    ],
                ],
            ]);
        } catch (\Throwable $e) {
            $res = null;
            report($e);
        }
        if (!$res || !$res->successful() || !$res->json('status') || !$res->json('data.authorization_url')) {
            if ($res) report(new \RuntimeException('Paystack initialize failed: HTTP ' . $res->status() . ' ' . mb_substr((string) $res->json('message'), 0, 200)));
            DB::table('tour_payments')->where('id', $pid)->update(['status' => 'failed', 'note' => 'Could not open the Paystack checkout']);
            throw new \RuntimeException('We could not open the payment page. You can pay on arrival instead, or try again.');
        }
        DB::table('tour_bookings')->where('id', $t->id)->whereNotIn('payment_status', ['paid', 'waived', 'refunded'])
            ->update(['payment_ref' => $ref, 'payment_option' => 'pay_now', 'payment_status' => 'pending']);
        return ['pay_url' => (string) $res->json('data.authorization_url'), 'access_code' => $res->json('data.access_code'), 'reference' => $ref];
    }

    /* ===================== Verify (return page + webhook) ===================== */

    /**
     * Ask Paystack for the real result of one reference and record it.
     * Returns the payment row afterwards, or null if the reference is unknown.
     */
    public static function verify(string $reference, int $timeout = 15): ?object
    {
        if (!preg_match(self::REF_RE, $reference)) return null;
        $p = DB::table('tour_payments')->where('reference', $reference)->first();
        if (!$p) return null;
        // Only open attempts are checked ("failed" too: an abandoned Mobile Money prompt can still be approved later)
        if (!in_array($p->status, ['pending', 'failed'], true) || !self::ready()) return $p;

        $res = self::http($timeout)->get('/transaction/verify/' . rawurlencode($reference));
        if (!$res->successful() && $res->status() !== 400 && $res->status() !== 404) {
            throw new \RuntimeException('Paystack verify failed: HTTP ' . $res->status());
        }
        $d = (array) $res->json('data');
        $status = (string) ($d['status'] ?? '');
        $match = $status === 'success'
            && (int) ($d['amount'] ?? -1) === (int) $p->amount_pesewas
            && strtoupper((string) ($d['currency'] ?? '')) === strtoupper($p->currency)
            && (string) ($d['reference'] ?? '') === $p->reference;

        if ($match) {
            self::markPaid((int) $p->id, $d);
        } elseif ($status === 'success') {
            // Paid, but not what we asked for: never count it, staff must check it in Paystack
            report(new \RuntimeException("Paystack amount/currency mismatch for $reference"));
            self::markFailed((int) $p->id, $d, 'Amount or currency did not match the booking: check this payment in Paystack');
        } elseif (in_array($status, ['failed', 'reversed', 'abandoned'], true) || in_array($res->status(), [400, 404], true)) {
            self::markFailed((int) $p->id, $d, $status ? "Paystack: $status" : 'Not found at Paystack');
        }
        // ongoing / pending / processing: stays pending (the page checks again)
        return DB::table('tour_payments')->where('id', $p->id)->first();
    }

    private static function markFailed(int $paymentId, array $d, string $note): void
    {
        DB::transaction(function () use ($paymentId, $d, $note) {
            $p = DB::table('tour_payments')->where('id', $paymentId)->lockForUpdate()->first();
            if (!$p || !in_array($p->status, ['pending', 'failed'], true)) return;
            DB::table('tour_payments')->where('id', $paymentId)->update(['status' => 'failed', 'note' => mb_substr($note, 0, 500),
                'channel' => $d['channel'] ?? $p->channel, 'raw_response' => $d ? json_encode(self::safe($d)) : $p->raw_response]);
            // The booking shows "failed" only if this was its latest attempt and nothing else settled it
            DB::table('tour_bookings')->where('id', $p->tour_booking_id)->where('payment_ref', $p->reference)
                ->whereIn('payment_status', ['pending', 'unpaid'])->update(['payment_status' => 'failed']);
        });
        $t = DB::table('tour_bookings')->where('id', DB::table('tour_payments')->where('id', $paymentId)->value('tour_booking_id'))->first();
        if ($t) self::push($t, 'payment');
    }

    /** Record a verified Paystack payment exactly once. Returns true only for the call that changed it. */
    public static function markPaid(int $paymentId, array $d): bool
    {
        $result = DB::transaction(function () use ($paymentId, $d) {
            $p = DB::table('tour_payments')->where('id', $paymentId)->lockForUpdate()->first();
            if (!$p || $p->status === 'paid') return false;
            $t = DB::table('tour_bookings')->where('id', $p->tour_booking_id)->lockForUpdate()->first();
            $channel = in_array($d['channel'] ?? '', ['mobile_money', 'card'], true) ? $d['channel'] : mb_substr((string) ($d['channel'] ?? 'paystack'), 0, 30);
            $paidAt = isset($d['paid_at']) && strtotime((string) $d['paid_at']) ? date('Y-m-d H:i:s', strtotime((string) $d['paid_at'])) : now()->toDateTimeString();
            $row = ['channel' => $channel, 'paystack_transaction_id' => isset($d['id']) ? (int) $d['id'] : null,
                'raw_response' => json_encode(self::safe($d)), 'customer_email' => $d['customer']['email'] ?? $p->customer_email];

            if ($t->payment_status === 'paid' || DB::table('tour_payments')->where('tour_booking_id', $t->id)->where('status', 'paid')->exists()) {
                // A second successful payment for the same booking: keep it visible for a refund, never count it twice
                DB::table('tour_payments')->where('id', $paymentId)->update($row + ['status' => 'duplicate', 'paid_at' => $paidAt,
                    'note' => 'Second payment for an already paid booking: refund it in the Paystack dashboard']);
                return 'duplicate';
            }
            DB::table('tour_payments')->where('id', $paymentId)->update($row + ['status' => 'paid', 'paid_at' => $paidAt]);
            DB::table('tour_bookings')->where('id', $t->id)->update(['payment_status' => 'paid', 'paid_at' => $paidAt,
                'payment_ref' => $p->reference, 'payment_option' => 'pay_now',
                'payment_method' => $channel === 'mobile_money' ? 'Mobile Money' : ($channel === 'card' ? 'Card' : $channel)]);
            return true;
        });

        $p = DB::table('tour_payments')->where('id', $paymentId)->first();
        $t = $p ? DB::table('tour_bookings')->where('id', $p->tour_booking_id)->first() : null;
        if ($result === 'duplicate' && $t) {
            Realtime::staff('tours', ['action' => 'payment', 'id' => (int) $t->id, 'row' => $t, 'assigned_to' => $t->assigned_to,
                'toast' => "Duplicate tour payment for #T{$t->id} ({$p->reference}): refund it in Paystack"]);
            return false;
        }
        if ($result !== true || !$t) return false;
        self::confirmed($t, $p);
        return true;
    }

    /** After a confirmed payment: staff toast + sound, the customer's bell, and an email with the receipt. */
    private static function confirmed(object $t, object $p): void
    {
        $amount = self::ghs((int) $p->amount_pesewas);
        $when = LeadController::when($t);
        // Paid after the hold ran out and the slot went to someone else: staff must agree another time (or refund)
        $clash = TourCapacity::over($t);
        if ($clash) {
            DB::table('tour_payments')->where('id', $p->id)->update(['note' => 'Paid late: this time is now double-booked. Call the customer to agree another time.']);
        }
        Realtime::staff('tours', ['action' => 'paid', 'id' => (int) $t->id, 'row' => $t, 'assigned_to' => $t->assigned_to,
            'toast' => "Tour fee paid: {$t->name}, $amount ({$t->tour_date} {$t->time_slot})" . ($clash ? '. This time is double-booked: call the customer' : '')]);
        if ($t->booked_by) {
            Realtime::member((int) $t->booked_by, 'tours', ['action' => 'paid', 'id' => (int) $t->id,
                'toast' => "Payment received for your tour on $when ($amount). Thank you!"]);
        }
        if ($t->email) {
            try {
                $link = self::receiptUrl($t);
                $channel = self::channelLabel($p->channel);
                Mail::raw("Hello {$t->name},\n\nPayment received for your tour on $when.\n\n"
                    . "Amount: $amount\nReference: {$p->reference}\nPaid with: $channel\nProperty: {$t->property_title}\nBooking ref: T{$t->id}\n\n"
                    . "Your receipt (link valid for 30 days):\n$link\n\n"
                    . "Our team will confirm the tour with you. " . self::scamLine() . "\n\nLeonards Homes",
                    fn ($m) => $m->to($t->email)->subject("Payment received for your tour on " . self::shortDate($t)));
            } catch (\Throwable $e) {
                report($e);
            }
        }
    }

    /** Push a payment change to staff screens and the customer's account (no toast). */
    public static function push(object $t, string $action): void
    {
        Realtime::staff('tours', ['action' => $action, 'id' => (int) $t->id, 'row' => $t, 'assigned_to' => $t->assigned_to]);
        if ($t->booked_by) Realtime::publish('tours', ['action' => $action, 'id' => (int) $t->id], 'member', (int) $t->booked_by);
    }

    /** Keep only what staff need from Paystack's answer; card and phone numbers masked, tokens dropped. */
    public static function safe(array $d): array
    {
        $a = (array) ($d['authorization'] ?? []);
        $phone = (string) ($a['mobile_money_number'] ?? $d['customer']['phone'] ?? '');
        return array_filter([
            'id' => $d['id'] ?? null, 'status' => $d['status'] ?? null, 'reference' => $d['reference'] ?? null,
            'amount' => $d['amount'] ?? null, 'currency' => $d['currency'] ?? null, 'channel' => $d['channel'] ?? null,
            'gateway_response' => isset($d['gateway_response']) ? mb_substr((string) $d['gateway_response'], 0, 120) : null,
            'paid_at' => $d['paid_at'] ?? null, 'fees' => $d['fees'] ?? null,
            'customer_email' => $d['customer']['email'] ?? null,
            'card' => !empty($a['last4']) ? trim(($a['brand'] ?? $a['card_type'] ?? 'card') . ' •••• ' . $a['last4']) : null,
            'bank' => $a['bank'] ?? null,
            'phone' => $phone !== '' ? str_repeat('•', max(0, strlen($phone) - 3)) . substr($phone, -3) : null,
        ], fn ($v) => $v !== null && $v !== '');
    }

    /* ===================== Webhook signature ===================== */

    /** true when the webhook request is really from Paystack. */
    public static function webhookValid(Request $r): bool
    {
        $raw = $r->getContent();
        $wh = self::webhookSecret();
        if ($wh !== '') {
            // Paystack-Signature: t=<unix>,v1=<key id>:<hex>[,v1=...]  -> HMAC-SHA512("<t>.<raw body>", whole whsec_ secret)
            $header = (string) $r->header('Paystack-Signature');
            $t = null; $sigs = [];
            foreach (explode(',', $header) as $part) {
                [$k, $v] = array_pad(explode('=', trim($part), 2), 2, '');
                if ($k === 't' && ctype_digit($v)) $t = (int) $v;
                if ($k === 'v1' && $v !== '') { $bits = explode(':', $v); $sigs[] = strtolower((string) end($bits)); }
            }
            if ($t === null || !$sigs || abs(time() - $t) > 300) return false;
            $expected = hash_hmac('sha512', $t . '.' . $raw, $wh);
            foreach ($sigs as $s) if (hash_equals($expected, $s)) return true;
            return false;
        }
        $key = self::secret();
        $sig = strtolower((string) $r->header('X-Paystack-Signature'));
        return $key !== '' && $sig !== '' && hash_equals(hash_hmac('sha512', $raw, $key), $sig);
    }

    /* ===================== Staff ===================== */

    /** Staff set paid (cash / MoMo received), waived, refunded or back to unpaid. A note is required. */
    public static function staffSet(object $t, string $status, string $note, object $user): object
    {
        if (!in_array($status, self::STAFF_STATUS, true)) throw new \InvalidArgumentException('Unknown payment status.');
        if ($t->payment_status === 'not_required') throw new \InvalidArgumentException('This tour has no booking fee.');
        if ($status === $t->payment_status) throw new \InvalidArgumentException('The payment is already ' . $status . '.');
        if ($status === 'refunded' && $t->payment_status !== 'paid') throw new \InvalidArgumentException('Only a paid booking fee can be marked as refunded.');
        if ($t->payment_status === 'paid' && $status !== 'refunded') throw new \InvalidArgumentException('This fee is paid. Refund it in the Paystack dashboard (or hand the cash back), then mark it as refunded.');

        DB::transaction(function () use ($t, $status, $note, $user) {
            $b = DB::table('tour_bookings')->where('id', $t->id)->lockForUpdate()->first();
            $paidRow = DB::table('tour_payments')->where('tour_booking_id', $t->id)->where('status', 'paid')->lockForUpdate()->first();
            if ($paidRow && $status === 'refunded') {
                DB::table('tour_payments')->where('id', $paidRow->id)->update(['status' => 'refunded',
                    'note' => mb_substr(trim(($paidRow->note ? $paidRow->note . ' · ' : '') . 'Refunded (recorded by staff)'), 0, 500)]);
            }
            DB::table('tour_payments')->insert([
                'tour_booking_id' => $t->id, 'reference' => 'LHT-' . $t->id . '-S' . Str::upper(Str::random(9)),
                'amount_pesewas' => in_array($status, ['paid', 'refunded'], true) ? self::pesewas($b) : 0, 'currency' => $b->currency ?? self::CURRENCY,
                'status' => $status === 'unpaid' ? 'failed' : $status, 'channel' => 'staff', 'paid_at' => $status === 'paid' ? now() : null,
                'note' => mb_substr(($status === 'unpaid' ? 'Set back to unpaid: ' : '') . $note, 0, 500), 'recorded_by' => $user->id, 'created_at' => now(),
            ]);
            DB::table('tour_bookings')->where('id', $t->id)->update(['payment_status' => $status,
                'paid_at' => $status === 'paid' ? now() : ($status === 'refunded' ? $b->paid_at : null),
                'payment_method' => $status === 'paid' ? 'Recorded by staff' : $b->payment_method]);
        });
        $row = DB::table('tour_bookings')->where('id', $t->id)->first();
        Activity::log((int) $user->id, 'payment_' . $status, 'tours', (int) $t->id,
            'Booking fee ' . self::ghs(self::pesewas($t)) . ": {$t->payment_status} -> $status. Note: $note");
        self::push($row, 'payment');
        if ($status === 'paid' && $row->booked_by) {
            Realtime::member((int) $row->booked_by, 'tours', ['action' => 'paid', 'id' => (int) $row->id,
                'toast' => 'Payment received for your tour on ' . LeadController::when($row) . ' (' . self::ghs(self::pesewas($row)) . '). Thank you!']);
        }
        return $row;
    }

    /** Every attempt for a booking, newest first (for the staff View modal). */
    public static function history(int $bookingId): array
    {
        return DB::table('tour_payments as p')->leftJoin('users as u', 'u.id', '=', 'p.recorded_by')->where('p.tour_booking_id', $bookingId)
            ->orderByDesc('p.id')->get(['p.id', 'p.reference', 'p.amount_pesewas', 'p.currency', 'p.status', 'p.channel', 'p.paystack_transaction_id',
                'p.paid_at', 'p.created_at', 'p.note', 'u.name as recorded_by_name', 'p.raw_response'])
            ->map(function ($p) {
                $raw = json_decode((string) $p->raw_response, true) ?: [];
                unset($p->raw_response);
                $p->detail = $raw['card'] ?? $raw['phone'] ?? null;
                $p->amount = self::ghs((int) $p->amount_pesewas);
                $p->channel_label = self::channelLabel($p->channel);
                return $p;
            })->all();
    }

    /* ===================== Receipt ===================== */

    public static function receiptUrl(object $t): string
    {
        return URL::temporarySignedRoute('tour.receipt', now()->addDays(30), ['id' => $t->id]);
    }

    public static function channelLabel(?string $c): string
    {
        return match ($c) { 'mobile_money' => 'Mobile Money', 'card' => 'Card', 'staff' => 'Recorded by staff', null, '' => '—', default => ucfirst(str_replace('_', ' ', $c)) };
    }

    public static function shortDate(object $t): string
    {
        $d = \DateTimeImmutable::createFromFormat('!Y-m-d', (string) $t->tour_date);
        return $d ? $d->format('j M Y') : (string) $t->tour_date;
    }

    public static function scamLine(): string
    {
        $s = Settings::all();
        $num = trim((string) ($s['phone1'] ?? '')) ?: (($s['whatsapp'] ?? '') ? '+' . $s['whatsapp'] : '');
        return 'Beware of scams: we only ever contact you from our official number' . ($num ? " $num" : '') . ' and never ask for extra payments by phone.';
    }
}
