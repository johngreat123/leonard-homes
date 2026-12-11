<?php

namespace App\Http\Controllers;

use App\Support\Html;
use App\Support\Realtime;
use App\Support\SessionPeek;
use App\Support\Settings;
use App\Support\TourPayments;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Website forms: enquiries (leads) and Book a Tour. Honeypot + rate limits + validation. */
class LeadController extends Controller
{
    public const INTERESTS = ['Buying', 'Renting', 'Airbnb / Hostel', 'Land', 'Custom build', 'Property management', 'Listing my property'];

    private function guard(Request $r, string $kind): void
    {
        // 5 per 10 minutes per session, 20 per hour per IP
        $this->throttle("$kind:s:" . $r->session()->getId(), 5, 600, 'Too many requests. Please call or WhatsApp us.');
        $this->throttle("$kind:ip:" . $r->ip(), 20, 3600, 'Too many requests. Please call or WhatsApp us.');
        if ($msg = \App\Support\Captcha::check($r)) $this->fail($msg, 422);
    }

    private function contact(Request $r): array
    {
        $d = $r->validate([
            'name'  => ['required', 'string', 'max:120'],
            'phone' => ['required', 'regex:/^[0-9+\s()-]{7,30}$/'],
            'email' => ['nullable', 'email:rfc', 'max:150'],
        ], ['name.required' => 'Please enter your name.', 'phone.required' => 'Please enter your phone number.',
            'phone.regex' => 'Please enter a valid phone number.', 'email.email' => 'Please enter a valid email address.']);
        return array_map(fn ($v) => is_string($v) ? trim(strip_tags($v)) : $v, $d);
    }

    private function property(Request $r): ?object
    {
        $id = (int) $r->input('property_id');
        return $id ? DB::table('properties')->where('id', $id)->where('review_status', 'approved')->first(['id', 'title', 'member_id', 'posted_by', 'handler_id']) : null;
    }

    /** The staff member handling this property (if active): enquiries and tours go straight to them. */
    private function handler(?object $prop): ?object
    {
        if (!$prop || !$prop->handler_id) return null;
        return DB::table('users')->where('id', $prop->handler_id)->where('active', 1)->first(['id', 'name']);
    }

    public function lead(Request $r)
    {
        if ($r->filled('website')) return response()->json(['ok' => true]); // honeypot
        $this->guard($r, 'lead');
        $c = $this->contact($r);
        $prop = $this->property($r);
        $interest = in_array($r->input('interest'), self::INTERESTS, true) ? $r->input('interest') : 'Buying';
        $row = [
            'name' => $c['name'], 'phone' => $c['phone'], 'email' => ($c['email'] ?? '') ?: null, 'interest' => $interest,
            'lead_type' => in_array($interest, ['Listing my property', 'Property management'], true) ? 'owner' : 'buyer',
            'property' => $prop->title ?? (mb_substr(trim(strip_tags((string) $r->input('property'))), 0, 200) ?: null),
            'property_id' => $prop->id ?? null,
            'member_id' => ($prop && $prop->posted_by === 'member') ? $prop->member_id : null,
            'assigned_to' => ($handler = $this->handler($prop))?->id,
            'message' => mb_substr(trim(strip_tags((string) $r->input('message'))), 0, 2000) ?: null,
            'source' => mb_substr(preg_replace('/[^a-z0-9_-]/i', '', (string) $r->input('source', 'website')), 0, 30) ?: 'website',
            'status' => 'new', 'created_at' => now(),
        ];
        $id = DB::table('leads')->insertGetId($row);
        $row['id'] = $id;
        Realtime::staff('leads', ['action' => 'created', 'id' => $id, 'row' => $row, 'assigned_to' => $row['assigned_to'],
            'toast' => "New enquiry from {$row['name']}" . ($row['property'] ? " about {$row['property']}" : '') . ($handler ? " · for {$handler->name}" : '')]);
        // The owner gets an anonymous "new interest" ping only: the sales team handles the enquiry
        if ($row['member_id']) Realtime::member((int) $row['member_id'], 'inbox', ['kind' => 'interest', 'toast' => "Someone is interested in {$row['property']}. Our sales team is handling it."]);
        return response()->json(['ok' => true]);
    }

    public const OWNER_SERVICES = ['Sell my property', 'Rent out my property', 'Property management', 'Airbnb / short-let management'];
    private const OWNER_TYPES = ['House', 'Townhouse', 'Apartment', 'Studio', 'Land', 'Commercial', 'Hostel'];

    /** "Sell or let your property with us": owner lead for the sales team (Leads › Owners). */
    public function ownerLead(Request $r)
    {
        if ($r->filled('website')) return response()->json(['ok' => true]); // honeypot
        $this->guard($r, 'owner');
        $c = $this->contact($r);
        $d = $r->validate([
            'service'        => ['required', 'in:' . implode(',', self::OWNER_SERVICES)],
            'property_type'  => ['required', 'in:' . implode(',', self::OWNER_TYPES)],
            'location'       => ['required', 'string', 'max:150'],
            'bedrooms'       => ['nullable', 'integer', 'min:0', 'max:50'],
            'expected_price' => ['nullable', 'numeric', 'min:0', 'max:1000000000'],
            'best_time'      => ['nullable', 'in:Any time,Morning,Afternoon,Evening'],
            'message'        => ['nullable', 'string', 'max:2000'],
        ], ['service.*' => 'Please choose what you would like us to do.', 'location.required' => 'Please enter where the property is.',
            'property_type.*' => 'Please choose the property type.', 'expected_price.*' => 'Please enter the price as a number.']);
        $loc = Html::text($d['location'], 150);
        $details = array_filter([
            'service' => $d['service'], 'property_type' => $d['property_type'], 'location' => $loc,
            'bedrooms' => isset($d['bedrooms']) ? (int) $d['bedrooms'] : null,
            'expected_price' => isset($d['expected_price']) ? round((float) $d['expected_price'], 2) : null,
            'best_time' => $d['best_time'] ?? 'Any time',
        ], fn ($v) => $v !== null && $v !== '');
        $price = isset($details['expected_price']) ? ' · expects GH₵ ' . number_format($details['expected_price']) . ($d['service'] === 'Sell my property' ? '' : ' / month') : '';
        $row = [
            'name' => $c['name'], 'phone' => $c['phone'], 'email' => ($c['email'] ?? '') ?: null,
            'interest' => in_array($d['service'], ['Property management', 'Airbnb / short-let management'], true) ? 'Property management' : 'Listing my property',
            'lead_type' => 'owner', 'details' => json_encode($details, JSON_UNESCAPED_UNICODE),
            'property' => mb_substr("{$d['property_type']} in $loc" . (isset($details['bedrooms']) ? " ({$details['bedrooms']} bed)" : ''), 0, 200),
            'message' => mb_substr("{$d['service']}$price. Best time to call: " . ($d['best_time'] ?? 'Any time') . '.'
                . (trim((string) ($d['message'] ?? '')) !== '' ? "\n\n" . trim(strip_tags($d['message'])) : ''), 0, 2000),
            'source' => 'owner-form', 'status' => 'new', 'created_at' => now(),
        ];
        $id = DB::table('leads')->insertGetId($row);
        $row['id'] = $id;
        Realtime::staff('leads', ['action' => 'created', 'id' => $id, 'row' => $row, 'assigned_to' => null,
            'toast' => "New owner lead: {$row['name']} · " . strtolower(str_replace(' my property', '', $d['service'])) . " · {$row['property']}"]);
        return response()->json(['ok' => true]);
    }

    /** Full days / full time slots for the booking form (no names or counts of other bookings). */
    public function availability()
    {
        $tz = new \DateTimeZone(config('app.timezone'));
        $from = new \DateTimeImmutable('today', $tz);
        $ahead = max(1, min(365, (int) (Settings::all()['tour_days_ahead'] ?? 60)));
        \App\Support\TourCapacity::checkExpiredSoon();
        return response()->json(\App\Support\TourCapacity::availability($from->format('Y-m-d'), $from->modify("+$ahead days")->format('Y-m-d')))
            ->header('Cache-Control', 'no-store');
    }

    public function tour(Request $r)
    {
        if ($r->filled('website')) return response()->json(['ok' => true]);
        $this->guard($r, 'tour');
        $c = $this->contact($r);
        $s = Settings::all();

        $date = \DateTimeImmutable::createFromFormat('!Y-m-d', (string) $r->input('tour_date'), new \DateTimeZone(config('app.timezone')));
        if (!$date) $this->fail('Please choose a tour date.', 422);
        $today = new \DateTimeImmutable('today', new \DateTimeZone(config('app.timezone')));
        if ($date < $today) $this->fail('Please choose a date from today onwards.', 422);
        if ($date > $today->modify('+' . (int) ($s['tour_days_ahead'] ?? 60) . ' days')) $this->fail('Please choose a date within the next ' . (int) ($s['tour_days_ahead'] ?? 60) . ' days.', 422);
        $blocked = array_filter(explode(',', (string) ($s['tour_blocked_days'] ?? '0')), 'strlen');
        if (in_array($date->format('w'), $blocked, true)) $this->fail('Tours are not available on that day. Please choose another date.', 422);

        $slots = array_map('trim', explode(',', (string) ($s['tour_slots'] ?? '')));
        $slot = (string) $r->input('time_slot');
        if (!in_array($slot, $slots, true)) $this->fail('Please choose a time slot.', 422);
        if ($date == $today && $slot <= now()->format('H:i')) $this->fail('That time has already passed today. Please choose a later slot.', 422);
        $type = $r->input('tour_type') === 'video' ? 'video' : 'in_person';

        // Booking fee: the CURRENT setting is copied onto the booking (pesewas + currency); later fee changes never touch it.
        // Any amount sent by the browser is ignored.
        $f = TourPayments::fee();
        $pesewas = $f['enabled'] ? $f['pesewas'] : 0;
        $option = 'none';
        if ($pesewas > 0) {
            // "On arrival" means being there in person; a video call tour is paid before (or arranged by staff when "Pay now" is off)
            $want = $r->input('payment_option') === 'pay_now' ? 'pay_now' : 'pay_on_arrival';
            if ($type === 'video') $option = $f['pay_now'] ? 'pay_now' : 'none';
            elseif ($want === 'pay_now') $option = $f['pay_now'] ? 'pay_now' : 'pay_on_arrival';
            else $option = $f['pay_arrival'] ? 'pay_on_arrival' : 'pay_now';
            if ($option === 'pay_now' && TourPayments::ready() && empty($c['email'])) {
                $this->fail('Please enter your email address to pay online: Paystack sends your receipt there.', 422);
            }
        }
        $fee = $pesewas / 100;

        $prop = $this->property($r);
        $booker = SessionPeek::member($r); // signed in to a member account in this browser -> shows under My tours
        $row = [
            'name' => $c['name'], 'phone' => $c['phone'], 'email' => ($c['email'] ?? '') ?: null,
            'property_id' => $prop->id ?? null,
            'property_title' => $prop->title ?? (mb_substr(trim(strip_tags((string) $r->input('property'))), 0, 200) ?: 'General tour / consultation'),
            'member_id' => ($prop && $prop->posted_by === 'member') ? $prop->member_id : null,
            'booked_by' => $booker?->id,
            'assigned_to' => ($handler = $this->handler($prop))?->id,
            'tour_date' => $date->format('Y-m-d'), 'time_slot' => $slot, 'tour_type' => $type,
            'note' => mb_substr(trim(strip_tags((string) $r->input('note'))), 0, 1000) ?: null,
            'status' => 'requested', 'created_at' => now(),
            'payment_option' => $option, 'payment_status' => $pesewas > 0 ? 'unpaid' : 'not_required',
            'fee_amount' => $pesewas > 0 ? $fee : null, 'fee_amount_pesewas' => $pesewas > 0 ? $pesewas : null, 'currency' => TourPayments::CURRENCY,
        ];
        // Unpaid "Pay now" bookings on that date whose hold ran out: ask Paystack one last time before reusing their slot
        \App\Support\TourCapacity::checkExpired($row['tour_date']);
        // Capacity (per day / per slot): checked and inserted under a lock on that date's bookings
        $id = DB::transaction(function () use ($row) {
            if ($why = \App\Support\TourCapacity::refuse($row['tour_date'], $row['time_slot'])) $this->fail($why, 409);
            return DB::table('tour_bookings')->insertGetId($row);
        });
        $row['id'] = $id;
        // Remember the booking in this visitor's session (lets them retry payment or switch to pay on arrival)
        $r->session()->put('my_tours', array_slice(array_merge((array) $r->session()->get('my_tours', []), [$id]), -20));

        $payNote = $fee > 0 ? ($option === 'pay_now' ? ' · pays before arrival' : ' · pays on arrival') : '';
        Realtime::staff('tours', ['action' => 'created', 'id' => $id, 'row' => $row, 'assigned_to' => $row['assigned_to'],
            'toast' => "Tour request: {$row['name']}, {$row['tour_date']} {$slot}$payNote" . ($handler ? " · for {$handler->name}" : '')]);
        if ($row['member_id']) Realtime::member((int) $row['member_id'], 'inbox', ['kind' => 'interest', 'toast' => "A viewing was requested for {$row['property_title']}. Our sales team is arranging it."]);

        if ($booker) Realtime::member((int) $booker->id, 'tours', ['action' => 'created', 'id' => $id]);

        $t = (object) $row;
        $out = ['ok' => true, 'id' => $id, 'ref' => "T$id", 'when' => self::when($t), 'whatsapp' => self::whatsapp($t),
            'fee' => $fee > 0 ? $fee : null, 'payment_option' => $option, 'linked' => (bool) $booker];
        if ($option === 'pay_now' && TourPayments::ready()) {
            try { $out += TourPayments::initialize($t); }   // pay_url, access_code, reference
            catch (\RuntimeException $e) { $out['pay_error'] = $e->getMessage(); }
        }
        return response()->json($out);
    }

    /** Who is visiting: the signed-in member's contact details (to pre-fill the forms), never cached. */
    public function visitor(Request $r)
    {
        $m = SessionPeek::member($r);
        return response()->json(['member' => $m ? ['name' => $m->name, 'phone' => $m->phone, 'email' => $m->email] : null])
            ->header('Cache-Control', 'private, no-store');
    }

    public static function when(object $t): string
    {
        $d = \DateTimeImmutable::createFromFormat('!Y-m-d', (string) $t->tour_date);
        return ($d ? $d->format('l j F Y') : $t->tour_date) . ' at ' . $t->time_slot;
    }

    /** WhatsApp link with a ready-made confirmation message. */
    public static function whatsapp(object $t): string
    {
        $pay = match ($t->payment_status ?? 'not_required') {
            'paid' => ' I have paid the booking fee online.',
            'unpaid' => ($t->payment_option ?? '') === 'pay_on_arrival' ? ' I will pay the booking fee on arrival.'
                : ' I want to pay the booking fee before the tour, please send me the payment details.',
            default => '',
        };
        $msg = "Hello Leonards Homes, I just booked a " . (($t->tour_type ?? '') === 'video' ? 'video call tour' : 'tour') . " of \"{$t->property_title}\" on "
            . self::when($t) . ". My name is {$t->name} (ref #T{$t->id}).$pay Please confirm.";
        return 'https://wa.me/' . preg_replace('/\D/', '', (string) Settings::get('whatsapp', '')) . '?text=' . rawurlencode($msg);
    }

    /** Cookie banner choices (no IP stored). */
    public function consent(Request $r)
    {
        $this->throttle('consent:' . $r->ip(), 30, 3600);
        $choice = $r->input('choice');
        if (!in_array($choice, ['accept_all', 'reject_non_essential', 'custom'], true)) $this->fail('Invalid choice.', 422);
        $cid = preg_match('/^[a-f0-9]{32}$/', (string) $r->input('consent_id')) ? $r->input('consent_id') : null;
        DB::table('consent_log')->insert([
            'consent_id' => $cid, 'choice' => $choice, 'analytics' => $r->boolean('analytics') ? 1 : 0,
            'policy_version' => mb_substr((string) Settings::get('cookie_policy_version', '1.0'), 0, 20), 'created_at' => now(),
        ]);
        return response()->json(['ok' => true]);
    }
}
