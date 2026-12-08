<?php

namespace Tests\Feature;

use App\Support\Settings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Tour capacity: most tours per day / per time slot. */
class TourCapacityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.turnstile.site_key' => '', 'services.turnstile.secret_key' => '', 'services.paystack.secret' => '']);
        Settings::set(['tour_fee_enabled' => '0', 'tour_blocked_days' => '', 'tour_slots' => '10:00,14:00', 'tour_days_ahead' => '60',
            'tour_max_per_day' => '0', 'tour_max_per_slot' => '0']);
    }

    private function date(): string { return now()->addDays(3)->toDateString(); }

    private function book(string $slot, string $phone = '0240000000')
    {
        return $this->postJson('/api/tour', ['name' => 'Ama Test', 'phone' => $phone, 'tour_date' => $this->date(), 'time_slot' => $slot, 'tour_type' => 'in_person']);
    }

    private function existing(string $slot, string $status = 'requested'): void
    {
        DB::table('tour_bookings')->insert(['name' => 'Kofi', 'phone' => '0240000001', 'property_title' => 'X', 'tour_date' => $this->date(),
            'time_slot' => $slot, 'tour_type' => 'in_person', 'status' => $status, 'created_at' => now()]);
    }

    public function test_no_limit_by_default_when_set_to_zero(): void
    {
        $this->existing('10:00'); $this->existing('10:00');
        $this->book('10:00')->assertOk();
    }

    public function test_a_full_slot_is_refused_and_reported_by_availability(): void
    {
        Settings::set(['tour_max_per_slot' => '1']);
        $this->existing('10:00');
        $this->book('10:00')->assertStatus(409)->assertJsonFragment(['error' => 'The 10:00 slot is fully booked on that day. Please choose another time.']);
        $this->getJson('/api/tours/availability')->assertOk()->assertJsonPath('full_slots.' . $this->date(), ['10:00'])->assertJsonPath('full_days', []);
        $this->book('14:00')->assertOk();   // another slot the same day is still free
        $this->assertSame(2, DB::table('tour_bookings')->count());
    }

    public function test_a_full_day_is_refused(): void
    {
        Settings::set(['tour_max_per_day' => '2']);
        $this->existing('10:00'); $this->existing('14:00');
        $this->book('14:00')->assertStatus(409);
        $this->getJson('/api/tours/availability')->assertJsonPath('full_days', [$this->date()]);
    }

    public function test_cancelled_bookings_free_their_place(): void
    {
        Settings::set(['tour_max_per_slot' => '1']);
        $this->existing('10:00', 'cancelled');
        $this->book('10:00')->assertOk();
    }

    public function test_availability_never_shows_other_peoples_details(): void
    {
        Settings::set(['tour_max_per_slot' => '1']);
        $this->existing('10:00');
        $json = $this->getJson('/api/tours/availability')->assertOk()->getContent();
        $this->assertStringNotContainsString('Kofi', $json);
        $this->assertStringNotContainsString('0240000001', $json);
    }
}
