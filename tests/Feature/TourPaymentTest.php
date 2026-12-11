<?php

namespace Tests\Feature;

use App\Models\Member;
use App\Models\User;
use App\Support\Settings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Paid tour bookings (Paystack). Paystack is never called for real: every request is answered by Http::fake().
 * Runs on the separate leonards_homes_test database (see phpunit.xml + tests/TestCase.php).
 */
class TourPaymentTest extends TestCase
{
    use RefreshDatabase;

    private const KEY = 'sk_test_1234567890abcdefABCDEF1234567890wxyz';
    private const WHSEC = 'whsec_TestSigningSecret1234567890';

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.turnstile.site_key' => '', 'services.turnstile.secret_key' => '',
            'services.paystack.secret' => '', 'services.paystack.webhook_secret' => '']);
        Http::preventStrayRequests();   // any un-faked outside call fails the test
        Settings::set([
            'tour_fee_enabled' => '1', 'tour_fee_amount' => '1.00', 'tour_fee_pay_now' => '1', 'tour_fee_pay_arrival' => '1',
            'tour_blocked_days' => '', 'tour_slots' => '10:00,14:00', 'tour_days_ahead' => '60', 'whatsapp' => '233500000000', 'phone1' => '+233 50 000 0000',
            'paystack_secret' => Crypt::encryptString(self::KEY),
        ]);
    }

    /* ---------------- helpers ---------------- */

    private function tourDate(): string
    {
        return now()->addDays(3)->toDateString();
    }

    private function book(array $extra = []): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/tour', array_merge([
            'name' => 'Ama Test', 'phone' => '0240000000', 'email' => 'ama@example.test',
            'tour_date' => $this->tourDate(), 'time_slot' => '10:00', 'tour_type' => 'in_person', 'payment_option' => 'pay_on_arrival',
        ], $extra));
    }

    private function booking(array $over = []): object
    {
        $id = DB::table('tour_bookings')->insertGetId(array_merge([
            'name' => 'Kofi Test', 'phone' => '0240000001', 'email' => 'kofi@example.test', 'property_title' => 'Test House',
            'tour_date' => $this->tourDate(), 'time_slot' => '10:00', 'tour_type' => 'in_person', 'status' => 'requested',
            'payment_option' => 'pay_now', 'payment_status' => 'pending', 'fee_amount' => 1.00, 'fee_amount_pesewas' => 100, 'currency' => 'GHS',
            'created_at' => now(),
        ], $over));
        return DB::table('tour_bookings')->where('id', $id)->first();
    }

    private function pending(object $t, ?string $ref = null): string
    {
        $ref ??= 'LHT-' . $t->id . '-AbCdEf1234';
        DB::table('tour_payments')->insert(['tour_booking_id' => $t->id, 'reference' => $ref, 'amount_pesewas' => 100, 'currency' => 'GHS',
            'status' => 'pending', 'customer_email' => $t->email, 'created_at' => now()]);
        DB::table('tour_bookings')->where('id', $t->id)->update(['payment_ref' => $ref]);
        return $ref;
    }

    private function fakeVerify(string $ref, int $amount = 100, string $currency = 'GHS', string $status = 'success'): void
    {
        Http::fake(['api.paystack.co/transaction/verify/*' => Http::response(['status' => true, 'data' => [
            'id' => 4242, 'status' => $status, 'reference' => $ref, 'amount' => $amount, 'currency' => $currency, 'channel' => 'mobile_money',
            'paid_at' => now()->toIso8601String(), 'customer' => ['email' => 'kofi@example.test'],
            'authorization' => ['authorization_code' => 'AUTH_secret_token', 'mobile_money_number' => '0241234567', 'channel' => 'mobile_money'],
        ]])]);
    }

    private function staff(string $role, string $email): User
    {
        $id = DB::table('users')->insertGetId(['name' => ucfirst($role) . ' ' . $email, 'email' => $email, 'role' => $role, 'password_hash' => Hash::make('x'), 'active' => 1]);
        return User::find($id);
    }

    private function member(string $email): Member
    {
        $id = DB::table('members')->insertGetId(['name' => 'Member ' . $email, 'phone' => '0200000000', 'email' => $email, 'password_hash' => Hash::make('x'), 'active' => 1]);
        return Member::find($id);
    }

    private function paidEvents(int $bookingId): int
    {
        return DB::table('realtime_events')->where('channel', 'tours')->where('audience', 'staff')
            ->where('payload', 'like', '%"action":"paid"%')->where('payload', 'like', '%"id":' . $bookingId . ',%')->count();
    }

    /* ---------------- 1. amount comes from the booking ---------------- */

    public function test_initialize_uses_the_stored_amount_even_if_the_browser_sends_another(): void
    {
        Http::fake(['api.paystack.co/transaction/initialize' => Http::response(['status' => true, 'data' => [
            'authorization_url' => 'https://checkout.paystack.com/test123', 'access_code' => 'test123', 'reference' => 'x']])]);

        $res = $this->book(['payment_option' => 'pay_now', 'amount' => 5, 'fee_amount_pesewas' => 1, 'fee' => '0.01']);
        $res->assertOk()->assertJsonPath('pay_url', 'https://checkout.paystack.com/test123')->assertJsonPath('access_code', 'test123')
            ->assertJsonPath('reference', fn ($x) => str_starts_with((string) $x, 'LHT-'));
        $t = DB::table('tour_bookings')->orderByDesc('id')->first();
        $this->assertSame(100, (int) $t->fee_amount_pesewas);
        $this->assertSame('GHS', $t->currency);
        $this->assertSame('pending', $t->payment_status);

        Http::assertSent(fn ($r) => str_ends_with($r->url(), '/transaction/initialize') && $r['amount'] === 100 && $r['currency'] === 'GHS'
            && $r->hasHeader('Authorization', 'Bearer ' . self::KEY) && $r['metadata']['tour_booking_id'] === (int) $t->id
            && preg_match('/^LHT-' . $t->id . '-[A-Za-z0-9]{10}$/', $r['reference']));
        $p = DB::table('tour_payments')->where('tour_booking_id', $t->id)->first();
        $this->assertSame('pending', $p->status);
        $this->assertSame(100, (int) $p->amount_pesewas);

        // "Pay" again later with a forged amount: still the booking's 100 pesewas
        $this->withSession(['my_tours' => [(int) $t->id]])->postJson("/api/tours/{$t->id}/pay", ['amount' => 1])->assertOk();
        Http::assertSentCount(2);
        Http::assertSent(fn ($r) => $r['amount'] === 100);
        Http::assertNotSent(fn ($r) => str_ends_with($r->url(), '/transaction/initialize') && $r['amount'] !== 100);
    }

    public function test_email_is_required_for_pay_now(): void
    {
        $this->book(['payment_option' => 'pay_now', 'email' => ''])->assertStatus(422)->assertJsonPath('error', fn ($e) => str_contains($e, 'email'));
    }

    /* ---------------- 2. fee changes never touch existing bookings ---------------- */

    public function test_changing_the_fee_does_not_change_an_existing_booking(): void
    {
        $this->book()->assertOk();
        $old = DB::table('tour_bookings')->orderByDesc('id')->first();
        $this->assertSame(100, (int) $old->fee_amount_pesewas);

        $admin = $this->staff('super_admin', 'boss@example.test');
        $this->actingAs($admin, 'web')->postJson('/api/admin/settings/tour-fee', ['data' => ['tour_fee_amount' => '2.00']])->assertOk()->assertJsonPath('changed', true);
        $this->assertSame(100, (int) DB::table('tour_bookings')->where('id', $old->id)->value('fee_amount_pesewas'));
        $this->assertStringContainsString('1.00 -> GH₵ 2.00', (string) DB::table('activity_log')->where('action', 'tour_fee')->value('details'));

        $this->book(['time_slot' => '14:00'])->assertOk();
        $this->assertSame(200, (int) DB::table('tour_bookings')->orderByDesc('id')->value('fee_amount_pesewas'));
    }

    public function test_fee_limits_and_who_can_change_it(): void
    {
        $manager = $this->staff('manager', 'man@example.test');
        $this->actingAs($manager, 'web')->postJson('/api/admin/settings/tour-fee', ['data' => ['tour_fee_amount' => '0.05']])->assertStatus(422);
        $this->actingAs($manager, 'web')->postJson('/api/admin/settings/tour-fee', ['data' => ['tour_fee_amount' => '10000.01']])->assertStatus(422);
        $this->actingAs($manager, 'web')->postJson('/api/admin/settings/tour-fee', ['data' => ['tour_fee_amount' => '0.10']])->assertOk();
        $marketing = $this->staff('marketing', 'mkt@example.test');
        $this->actingAs($marketing, 'web')->postJson('/api/admin/settings/tour-fee', ['data' => ['tour_fee_amount' => '5.00']])->assertStatus(403);
        $this->assertSame('0.10', Settings::get('tour_fee_amount'));
    }

    /* ---------------- 3. verify: status + amount + currency must match ---------------- */

    public function test_verify_marks_paid_only_when_status_amount_and_currency_match(): void
    {
        $t = $this->booking();
        $ref = $this->pending($t);
        $this->fakeVerify($ref);

        $this->getJson('/api/tours/payment/verify?reference=' . $ref)->assertOk()
            ->assertJsonPath('paid', true)->assertJsonPath('amount', 'GH₵ 1.00')->assertJsonPath('channel', 'Mobile Money')
            ->assertJsonPath('reference', $ref)->assertJsonPath('receipt_url', fn ($u) => is_string($u) && str_contains($u, 'signature='));
        $this->assertSame('paid', DB::table('tour_bookings')->where('id', $t->id)->value('payment_status'));
        $p = DB::table('tour_payments')->where('reference', $ref)->first();
        $this->assertSame('paid', $p->status);
        $this->assertSame(4242, (int) $p->paystack_transaction_id);
        // Stored Paystack answer: phone masked, reusable authorization token dropped
        $this->assertStringNotContainsString('AUTH_secret_token', $p->raw_response);
        $this->assertStringNotContainsString('0241234567', $p->raw_response);
        $this->assertStringContainsString('567', $p->raw_response);
        // Confirmation email with the receipt link
        $mails = app('mail.manager')->mailer()->getSymfonyTransport()->messages();
        $this->assertCount(1, $mails);
        $this->assertStringContainsString('Payment received for your tour on', $mails->first()->getOriginalMessage()->getSubject());
    }

    public function test_verify_with_the_wrong_amount_marks_failed(): void
    {
        $t = $this->booking();
        $ref = $this->pending($t);
        $this->fakeVerify($ref, amount: 50);
        $this->getJson('/api/tours/payment/verify?reference=' . $ref)->assertOk()->assertJsonPath('paid', false);
        $this->assertSame('failed', DB::table('tour_payments')->where('reference', $ref)->value('status'));
        $this->assertSame('failed', DB::table('tour_bookings')->where('id', $t->id)->value('payment_status'));
    }

    public function test_verify_with_the_wrong_currency_marks_failed(): void
    {
        $t = $this->booking();
        $ref = $this->pending($t);
        $this->fakeVerify($ref, currency: 'NGN');
        $this->getJson('/api/tours/payment/verify?reference=' . $ref)->assertOk()->assertJsonPath('paid', false);
        $this->assertNotSame('paid', DB::table('tour_bookings')->where('id', $t->id)->value('payment_status'));
    }

    public function test_query_string_values_are_never_trusted(): void
    {
        $t = $this->booking();
        $ref = $this->pending($t);
        $this->fakeVerify($ref, status: 'abandoned');
        $this->getJson("/api/tours/payment/verify?reference=$ref&status=success&amount=100")->assertOk()->assertJsonPath('paid', false);
        $this->getJson('/api/tours/payment/verify?reference=LHT-999-AAAAAAAAAA')->assertNotFound();
    }

    /* ---------------- 4. webhook ---------------- */

    private function chargeSuccess(string $ref): string
    {
        return json_encode(['event' => 'charge.success', 'data' => ['reference' => $ref, 'amount' => 100, 'currency' => 'GHS', 'status' => 'success']]);
    }

    public function test_webhook_with_a_bad_signature_is_rejected(): void
    {
        $t = $this->booking();
        $ref = $this->pending($t);
        $body = $this->chargeSuccess($ref);
        $this->call('POST', '/api/payments/paystack/webhook', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_PAYSTACK_SIGNATURE' => str_repeat('a', 128)], $body)->assertStatus(401);
        $this->call('POST', '/api/payments/paystack/webhook', [], [], [], ['CONTENT_TYPE' => 'application/json'], $body)->assertStatus(401);
        $this->assertSame('pending', DB::table('tour_payments')->where('reference', $ref)->value('status'));
    }

    public function test_valid_webhook_marks_paid_once_even_if_delivered_twice(): void
    {
        $t = $this->booking();
        $ref = $this->pending($t);
        $this->fakeVerify($ref);
        $body = $this->chargeSuccess($ref);
        $sig = hash_hmac('sha512', $body, self::KEY);
        for ($i = 0; $i < 2; $i++) {
            $this->call('POST', '/api/payments/paystack/webhook', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_PAYSTACK_SIGNATURE' => $sig], $body)->assertOk();
        }
        $this->assertSame('paid', DB::table('tour_bookings')->where('id', $t->id)->value('payment_status'));
        $this->assertSame(1, DB::table('tour_payments')->where('tour_booking_id', $t->id)->where('status', 'paid')->count());
        $this->assertSame(1, $this->paidEvents((int) $t->id), 'staff are told once');
        $this->assertCount(1, app('mail.manager')->mailer()->getSymfonyTransport()->messages(), 'one email');
        Http::assertSentCount(1);   // the second delivery does not even ask Paystack again

        // The return page arriving afterwards changes nothing either
        $this->getJson('/api/tours/payment/verify?reference=' . $ref)->assertOk()->assertJsonPath('paid', true);
        $this->assertSame(1, $this->paidEvents((int) $t->id));
    }

    public function test_webhook_signing_secret_format(): void
    {
        Settings::set(['paystack_webhook_secret' => Crypt::encryptString(self::WHSEC)]);
        $t = $this->booking();
        $ref = $this->pending($t);
        $this->fakeVerify($ref);
        $body = $this->chargeSuccess($ref);
        $ts = time();
        $good = hash_hmac('sha512', $ts . '.' . $body, self::WHSEC);
        $send = fn ($h) => $this->call('POST', '/api/payments/paystack/webhook', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_PAYSTACK_SIGNATURE' => $h], $body);

        $send('t=' . ($ts - 301) . ',v1=key_1:' . hash_hmac('sha512', ($ts - 301) . '.' . $body, self::WHSEC))->assertStatus(401);   // too old
        $send("t=$ts,v1=key_1:" . str_repeat('0', 128))->assertStatus(401);
        // The old style header is not accepted once a signing secret is set
        $this->call('POST', '/api/payments/paystack/webhook', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_PAYSTACK_SIGNATURE' => hash_hmac('sha512', $body, self::KEY)], $body)->assertStatus(401);
        $this->assertSame('pending', DB::table('tour_payments')->where('reference', $ref)->value('status'));

        $send("t=$ts,v1=key_old:" . str_repeat('1', 128) . ",v1=key_2:$good")->assertOk();   // any v1 may match
        $this->assertSame('paid', DB::table('tour_payments')->where('reference', $ref)->value('status'));
    }

    /* ---------------- 5. ownership ---------------- */

    public function test_member_cannot_see_or_pay_another_members_booking(): void
    {
        $a = $this->member('a@example.test');
        $b = $this->member('b@example.test');
        $t = $this->booking(['booked_by' => $a->id, 'payment_status' => 'unpaid']);
        Http::fake();

        $this->actingAs($b, 'member')->getJson('/api/account/tours')->assertOk()->assertJsonCount(0, 'rows');
        $this->actingAs($b, 'member')->postJson("/api/account/tours/{$t->id}/pay")->assertNotFound();
        $this->postJson("/api/tours/{$t->id}/pay")->assertNotFound();   // not booked in this browser either
        Http::assertNothingSent();

        $this->actingAs($a, 'member')->getJson('/api/account/tours')->assertOk()->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.payment_status', 'unpaid');
    }

    public function test_payments_page_lists_attempts_with_totals_and_agents_see_only_their_tours(): void
    {
        $boss = $this->staff('super_admin', 'boss@example.test');
        $ama = $this->staff('agent', 'agent1@example.test');
        $kofi = $this->staff('agent', 'agent2@example.test');
        $mine = $this->booking(['assigned_to' => $ama->id, 'name' => 'Abena Mine']);
        $other = $this->booking(['assigned_to' => $kofi->id, 'name' => 'Yaw Other']);
        $ref = $this->pending($mine, 'LHT-' . $mine->id . '-PaidPaid12');
        DB::table('tour_payments')->where('reference', $ref)->update(['status' => 'paid', 'paid_at' => now(), 'channel' => 'mobile_money',
            'raw_response' => json_encode(['phone' => '•••••••567', 'gateway_response' => 'Approved'])]);
        $this->pending($other, 'LHT-' . $other->id . '-Pending123');

        $r = $this->actingAs($boss, 'web')->getJson('/api/admin/tours/payments')->assertOk()
            ->assertJsonPath('total', 2)->assertJsonPath('totals.collected', 'GH₵ 1.00')->assertJsonPath('totals.collected_n', 1)->assertJsonPath('totals.pending_n', 1);
        $this->assertStringNotContainsString('AUTH_', $r->getContent());
        $this->actingAs($boss, 'web')->getJson('/api/admin/tours/payments?status=paid')->assertJsonPath('total', 1)->assertJsonPath('rows.0.detail', '•••••••567');
        $this->actingAs($boss, 'web')->getJson('/api/admin/tours/payments?q=Pending123')->assertJsonPath('total', 1)->assertJsonPath('rows.0.name', 'Yaw Other');
        $this->actingAs($boss, 'web')->getJson('/api/admin/tours/payments?q=T' . $mine->id)->assertJsonPath('rows.0.booking_id', $mine->id);

        // An agent only sees payments for tours assigned to them (rows and totals)
        $this->actingAs($ama, 'web')->getJson('/api/admin/tours/payments')->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('rows.0.name', 'Abena Mine')->assertJsonPath('totals.pending_n', 0);
    }

    public function test_agent_cannot_record_payment_on_another_agents_tour(): void
    {
        $ama = $this->staff('agent', 'agent1@example.test');
        $kofi = $this->staff('agent', 'agent2@example.test');
        $t = $this->booking(['assigned_to' => $kofi->id, 'payment_status' => 'unpaid', 'payment_option' => 'pay_on_arrival']);

        $this->actingAs($ama, 'web')->postJson("/api/admin/tours/{$t->id}/payment", ['status' => 'paid', 'note' => 'Cash received'])->assertForbidden();
        $this->actingAs($ama, 'web')->getJson("/api/admin/tours/{$t->id}/payments")->assertNotFound();
        $this->assertSame('unpaid', DB::table('tour_bookings')->where('id', $t->id)->value('payment_status'));

        // A note is required, then the assigned agent can record it
        $this->actingAs($kofi, 'web')->postJson("/api/admin/tours/{$t->id}/payment", ['status' => 'paid', 'note' => ''])->assertStatus(422);
        $this->actingAs($kofi, 'web')->postJson("/api/admin/tours/{$t->id}/payment", ['status' => 'paid', 'note' => 'GH₵ 1 cash at the property'])->assertOk();
        $this->assertSame('paid', DB::table('tour_bookings')->where('id', $t->id)->value('payment_status'));
        $this->assertStringContainsString('cash at the property', (string) DB::table('activity_log')->where('action', 'payment_paid')->value('details'));
        // The generic edit form cannot change it without a note
        $this->actingAs($kofi, 'web')->postJson('/api/admin/e/tours', ['data' => ['id' => $t->id, 'payment_status' => 'waived']])->assertStatus(422);
    }

    /* ---------------- 6. the secret key never leaves the server ---------------- */

    public function test_secret_key_never_appears_in_any_json_response(): void
    {
        $admin = $this->staff('super_admin', 'boss@example.test');
        Http::fake(['api.paystack.co/balance' => Http::response(['status' => true, 'data' => []])]);
        $responses = [
            $this->getJson('/api/site'),
            $this->actingAs($admin, 'web')->getJson('/api/admin/settings'),
            $this->actingAs($admin, 'web')->getJson('/api/admin/settings/tour-fee'),
            $this->actingAs($admin, 'web')->postJson('/api/admin/settings/paystack', ['secret_key' => self::KEY, 'webhook_secret' => self::WHSEC]),
        ];
        foreach ($responses as $res) {
            $res->assertOk();
            $this->assertStringNotContainsString(self::KEY, $res->getContent());
            $this->assertStringNotContainsString(self::WHSEC, $res->getContent());
            $this->assertStringNotContainsString('1234567890abcdef', $res->getContent());
        }
        $responses[3]->assertJsonPath('paystack.masked', 'sk_test_••••wxyz')->assertJsonPath('paystack.mode', 'test');
        Http::assertSent(fn ($r) => str_ends_with($r->url(), '/balance'));
        $this->assertStringNotContainsString(self::KEY, (string) DB::table('activity_log')->where('action', 'paystack_connect')->value('details'));
        $this->assertNotSame(self::KEY, Settings::get('paystack_secret'));   // stored encrypted
    }

    public function test_a_key_that_cannot_be_decrypted_asks_to_paste_it_again(): void
    {
        Settings::set(['paystack_secret' => 'not-a-valid-encrypted-value']);
        $admin = $this->staff('super_admin', 'boss@example.test');
        $this->actingAs($admin, 'web')->getJson('/api/admin/settings/tour-fee')->assertOk()
            ->assertJsonPath('paystack.broken', true)->assertJsonPath('paystack.connected', false);
    }

    /* ---------------- 6. 30-minute hold for unpaid "Pay now" bookings ---------------- */

    private function fakePaystack(string $verifyStatus = 'abandoned'): void
    {
        Http::fake([
            'api.paystack.co/transaction/initialize' => Http::response(['status' => true, 'data' => ['authorization_url' => 'https://checkout.paystack.com/abc', 'access_code' => 'abc']]),
            'api.paystack.co/transaction/verify/*' => fn ($r) => Http::response(['status' => true, 'data' => [
                'id' => 77, 'status' => $verifyStatus, 'reference' => rawurldecode(basename($r->url())), 'amount' => 100, 'currency' => 'GHS', 'channel' => 'mobile_money', 'paid_at' => now()->toIso8601String()]]),
        ]);
    }

    /** A "Pay now" booking on the 10:00 slot whose only payment attempt is $minutes old. */
    private function heldBooking(int $minutes, array $over = []): object
    {
        Settings::set(['tour_max_per_slot' => '1']);
        $t = $this->booking(['created_at' => now()->subMinutes($minutes)] + $over);
        $this->pending($t);
        DB::table('tour_payments')->where('tour_booking_id', $t->id)->update(['created_at' => now()->subMinutes($minutes)]);
        return DB::table('tour_bookings')->where('id', $t->id)->first();
    }

    public function test_unpaid_pay_now_booking_keeps_its_slot_for_30_minutes_only(): void
    {
        $this->fakePaystack();
        $t = $this->heldBooking(29);
        $this->book()->assertStatus(409);
        Http::assertNothingSent();

        $this->travel(2)->minutes();
        $this->getJson('/api/tours/availability')->assertOk()->assertJsonPath('full_slots', []);
        $this->book()->assertOk();   // Paystack was asked once more, then the slot was given back
        $this->assertSame('requested', DB::table('tour_bookings')->where('id', $t->id)->value('status'), 'the old booking itself is kept');
        $this->assertSame('failed', DB::table('tour_bookings')->where('id', $t->id)->value('payment_status'));
    }

    public function test_the_final_check_finds_a_payment_we_were_never_told_about(): void
    {
        $this->fakePaystack('success');
        $t = $this->heldBooking(45);
        $this->book()->assertStatus(409);
        $this->assertSame('paid', DB::table('tour_bookings')->where('id', $t->id)->value('payment_status'));
    }

    public function test_slot_is_kept_when_paystack_cannot_be_reached(): void
    {
        Http::fake(['api.paystack.co/*' => Http::response('', 500)]);
        $this->heldBooking(45);
        $this->book()->assertStatus(409);
    }

    public function test_confirmed_on_arrival_and_staff_handled_bookings_are_never_released(): void
    {
        $this->fakePaystack();
        $t = $this->heldBooking(600, ['status' => 'confirmed']);
        $this->book()->assertStatus(409);
        DB::table('tour_bookings')->where('id', $t->id)->update(['status' => 'requested', 'payment_option' => 'pay_on_arrival', 'payment_status' => 'unpaid']);
        $this->book()->assertStatus(409);
        // Staff dealt with the fee by hand
        DB::table('tour_bookings')->where('id', $t->id)->update(['payment_option' => 'pay_now', 'payment_status' => 'unpaid']);
        DB::table('tour_payments')->where('tour_booking_id', $t->id)->update(['status' => 'failed', 'recorded_by' => $this->staff('manager', 'm2@example.test')->id]);
        $this->book()->assertStatus(409);
    }

    public function test_released_booking_cannot_be_paid_once_the_slot_is_taken_but_can_while_it_is_free(): void
    {
        $this->fakePaystack();
        $t = $this->heldBooking(45);
        $mine = ['my_tours' => [(int) $t->id]];
        \App\Support\TourCapacity::checkExpired();
        $this->withSession($mine)->postJson("/api/tours/{$t->id}/pay")->assertOk()->assertJsonPath('access_code', 'abc');
        $this->book()->assertStatus(409);   // trying again holds the slot for another 30 minutes

        $this->travel(31)->minutes();
        $this->book()->assertOk();
        $this->withSession($mine)->postJson("/api/tours/{$t->id}/pay")->assertStatus(422)->assertJsonPath('error', fn ($e) => str_contains($e, 'no longer held'));
        $this->withSession($mine)->postJson("/api/tour/{$t->id}/pay-later")->assertStatus(422);
        $this->assertSame(2, DB::table('tour_payments')->where('tour_booking_id', $t->id)->count(), 'no new attempt was started');
    }

    public function test_late_payment_for_a_slot_already_given_away_warns_staff(): void
    {
        $this->fakePaystack();
        $t = $this->heldBooking(45);
        $this->book()->assertOk();
        \App\Support\TourPayments::markPaid((int) DB::table('tour_payments')->where('tour_booking_id', $t->id)->value('id'), ['id' => 9, 'channel' => 'mobile_money']);
        $this->assertSame('paid', DB::table('tour_bookings')->where('id', $t->id)->value('payment_status'));
        $this->assertStringContainsString('double-booked', (string) DB::table('tour_payments')->where('tour_booking_id', $t->id)->value('note'));
    }

    public function test_paystack_popup_is_allowed_on_the_website_but_not_in_the_admin(): void
    {
        $site = $this->get('/')->headers;
        foreach (['https://js.paystack.co', 'https://checkout.paystack.com', 'https://api.paystack.co'] as $u) $this->assertStringContainsString($u, $site->get('Content-Security-Policy'));
        $this->assertSame('same-origin-allow-popups', $site->get('Cross-Origin-Opener-Policy'));
        $admin = $this->get('/admin')->headers;
        $this->assertStringNotContainsString('paystack', $admin->get('Content-Security-Policy'));
        $this->assertSame('same-origin', $admin->get('Cross-Origin-Opener-Policy'));
    }
}
