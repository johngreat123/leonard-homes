<?php

use App\Support\Appearance;
use App\Support\LegalDefaults;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Starter content for the new features. Only inserts what is missing, so it never
 * overwrites anything edited in the admin dashboard.
 */
return new class extends Migration
{
    public function up(): void
    {
        $now = now();

        /* Settings */
        $defaults = [
            'tour_blocked_days' => '0',                     // 0 = Sunday (comma list, 0-6)
            'tour_slots'        => '09:00,10:00,11:00,12:00,13:00,14:00,15:00,16:00',
            'tour_days_ahead'   => '60',
            'analytics_full_ip' => '0',                     // OFF by default
            'cookie_policy_version' => '1.0',
            'footer_text'       => 'A community-focused real estate and construction firm, committed to exceptional service and craftsmanship.',
            'appearance'        => json_encode(Appearance::DEFAULTS),
            'appearance_version'=> '1',
            'menu_version'      => '1',
            'logo'              => 'https://leonardshomes.com/wp-content/uploads/2022/01/leonards-homes.png',
            'favicon'           => 'https://leonardshomes.com/wp-content/uploads/2022/01/leonards-homes.png',
        ];
        foreach ($defaults as $k => $v) DB::table('settings')->insertOrIgnore(['key_name' => $k, 'value' => $v]);

        /* Hero slides (start from the current hero) */
        if (!DB::table('slides')->exists()) {
            $hero = DB::table('settings')->whereIn('key_name', ['hero_title', 'hero_subtitle', 'hero_image'])->pluck('value', 'key_name');
            $img = 'https://leonardshomes.com/wp-content/uploads/';
            DB::table('slides')->insert([
                ['title' => $hero['hero_title'] ?? 'Your dream home, built and delivered with care.', 'subtitle' => $hero['hero_subtitle'] ?? '',
                 'image' => $hero['hero_image'] ?? $img . '2025/02/lhl-devt-site.jpg', 'button_label' => 'Explore Properties', 'button_url' => '/properties', 'sort_order' => 1, 'active' => 1],
                ['title' => 'Short stays and hostels, fully managed.', 'subtitle' => 'Furnished, serviced units in prime Accra locations, or let us turn your property into a steady income.',
                 'image' => $img . 'classified-listing/2025/02/IMG-20250131-WA0042.jpg', 'button_label' => 'See Airbnb Properties', 'button_url' => '/properties?type=airbnb', 'sort_order' => 2, 'active' => 1],
                ['title' => 'Own property? Advertise it for free.', 'subtitle' => 'List your home, land or Airbnb and reach serious buyers and tenants.',
                 'image' => $img . 'classified-listing/2025/02/IMG-20250131-WA0050.jpg', 'button_label' => 'Advertise for Free', 'button_url' => '/account/post', 'sort_order' => 3, 'active' => 1],
            ]);
        }

        /* Existing photos become the first gallery image of each property */
        foreach (DB::table('properties')->whereNotNull('image')->where('image', '!=', '')->get(['id', 'image', 'title']) as $p) {
            if (!DB::table('property_images')->where('property_id', $p->id)->exists()) {
                DB::table('property_images')->insert(['property_id' => $p->id, 'path' => $p->image, 'thumb' => $p->image, 'alt' => $p->title, 'sort_order' => 0, 'is_cover' => 1]);
            }
        }
        DB::table('properties')->whereNull('map_query')->update(['map_query' => DB::raw('location')]);

        /* Legal pages (draft text: have a lawyer review before publishing) */
        foreach (LegalDefaults::pages() as $pg) {
            if (!DB::table('pages')->where('slug', $pg['slug'])->exists()) {
                DB::table('pages')->insert($pg + ['type' => 'legal', 'status' => 'published', 'meta_title' => $pg['title'] . ' | Leonards Homes', 'created_at' => $now, 'updated_at' => $now]);
            }
        }

        /* Service pages built with the page builder (used by the menu) */
        $servicePages = [
            'property-sales-service' => ['Property Sales Service', 'Selling your property? We market it, find serious buyers and handle the paperwork.', 'Buy or sell with confidence',
                '<p>Whether you are buying your first home or selling an investment, our team handles valuation, marketing, viewings, negotiation and documentation, so the sale is safe and smooth.</p><ul><li>Professional photos and listing on our website</li><li>Verified buyers and accompanied viewings</li><li>Support with title checks and registration</li></ul>'],
            'property-rentals-service' => ['Property Rentals Service', 'Find a home to rent, or let us find reliable tenants for yours.', 'Renting made simple',
                '<p>We match landlords with verified tenants and help tenants find homes that fit their budget and lifestyle.</p><ul><li>Tenant screening and tenancy agreements</li><li>Rent collection and property management on request</li><li>Cleaning, fumigation and maintenance between tenancies</li></ul>'],
            'airbnb-letting' => ['Airbnb Letting Information', 'Turn your property into a steady short-stay income: we manage everything.', 'How Airbnb letting works with us',
                '<p>We set up, list and manage your property on short-stay platforms, welcome guests, clean between stays and send you clear reports on bookings and earnings.</p><ul><li>Furnishing and setup advice</li><li>Guest communication and check-in</li><li>Professional cleaning and fumigation</li><li>Monthly owner reports</li></ul>'],
        ];
        foreach ($servicePages as $slug => [$title, $sub, $h, $html]) {
            if (DB::table('pages')->where('slug', $slug)->exists()) continue;
            $sections = [
                ['id' => 'b1', 'type' => 'hero', 'data' => ['title' => $title, 'subtitle' => $sub, 'image' => 'https://leonardshomes.com/wp-content/uploads/2025/02/lhl-devt-site.jpg', 'button_label' => 'Talk to us', 'button_url' => '#contact'],
                 'style' => ['background' => 'image', 'align' => 'center', 'spacing' => 'large', 'animation' => 'fade', 'mobile' => true, 'desktop' => true, 'anchor' => '']],
                ['id' => 'b2', 'type' => 'richtext', 'data' => ['heading' => $h, 'html' => $html],
                 'style' => ['background' => 'white', 'align' => 'left', 'spacing' => 'medium', 'animation' => 'slide', 'mobile' => true, 'desktop' => true, 'anchor' => '']],
                ['id' => 'b3', 'type' => 'cta', 'data' => ['title' => 'Ready to get started?', 'text' => 'Call, WhatsApp or send us a message and our team will respond quickly.', 'button_label' => 'Send an enquiry', 'button_url' => '#contact'],
                 'style' => ['background' => 'gradient', 'align' => 'center', 'spacing' => 'medium', 'animation' => 'zoom', 'mobile' => true, 'desktop' => true, 'anchor' => '']],
                ['id' => 'b4', 'type' => 'contact', 'data' => ['heading' => 'Send an enquiry', 'interest' => $slug === 'airbnb-letting' ? 'Airbnb / Hostel' : ($slug === 'property-rentals-service' ? 'Renting' : 'Buying')],
                 'style' => ['background' => 'ice', 'align' => 'left', 'spacing' => 'medium', 'animation' => 'fade', 'mobile' => true, 'desktop' => true, 'anchor' => 'contact']],
            ];
            DB::table('pages')->insert(['slug' => $slug, 'title' => $title, 'type' => 'custom', 'status' => 'published', 'sections' => json_encode($sections),
                'meta_title' => $title . ' | Leonards Homes', 'meta_description' => $sub, 'created_at' => $now, 'updated_at' => $now]);
        }

        /* Menus matching the current site */
        if (!DB::table('menus')->exists()) {
            $main = [
                ['Home', 'custom_url', null, '/', 'link', []],
                ['Our Properties', 'custom_url', null, '/properties', 'link', [
                    ['For Sale', 'property_category', 'sale', null],
                    ['For Rent', 'property_category', 'rent', null],
                    ['Property Sales Service', 'page', 'property-sales-service', null],
                    ['Property Rentals Service', 'page', 'property-rentals-service', null],
                ]],
                ['Airbnb', 'property_category', 'airbnb', null, 'link', [
                    ['Airbnb Properties', 'property_category', 'airbnb', null],
                    ['Airbnb Letting Information', 'page', 'airbnb-letting', null],
                ]],
                ['About Us', 'custom_url', null, '/about', 'link', []],
                ['Contact Us', 'anchor', 'contact', '/', 'link', []],
                ['Advertise Property for Free', 'custom_url', null, '/account/post', 'button', []],
            ];
            foreach (['header' => 'Main menu', 'mobile' => 'Mobile menu'] as $loc => $name) {
                $menuId = DB::table('menus')->insertGetId(['name' => $name, 'location' => $loc]);
                foreach ($main as $i => [$label, $type, $target, $url, $style, $children]) {
                    $pid = DB::table('menu_items')->insertGetId(['menu_id' => $menuId, 'label' => $label, 'type' => $type, 'target_id' => $target, 'url' => $url, 'style' => $style, 'sort_order' => $i]);
                    foreach ($children as $j => [$cl, $ct, $cTarget, $cu]) {
                        DB::table('menu_items')->insert(['menu_id' => $menuId, 'parent_id' => $pid, 'label' => $cl, 'type' => $ct, 'target_id' => $cTarget, 'url' => $cu, 'sort_order' => $j]);
                    }
                }
            }
            $footer = [
                'footer_1' => ['Properties', [['For Sale', 'property_category', 'sale', null], ['For Rent', 'property_category', 'rent', null], ['Airbnb & Hostels', 'property_category', 'airbnb', null],
                    ['Advertise for Free', 'custom_url', null, '/account/post'], ['Member Login', 'custom_url', null, '/account/login']]],
                'footer_2' => ['Company', [['About Us', 'custom_url', null, '/about'], ['Services', 'anchor', 'services', '/'], ['Developments', 'anchor', 'developments', '/'],
                    ['Privacy Policy', 'page', 'privacy', null], ['Cookie Policy', 'page', 'cookies', null], ['Terms of Use', 'page', 'terms', null],
                    ['Cookie settings', 'custom_url', null, '#cookie-settings'], ['Staff Login', 'custom_url', null, '/admin']]],
            ];
            foreach ($footer as $loc => [$name, $items]) {
                $menuId = DB::table('menus')->insertGetId(['name' => $name, 'location' => $loc]);
                foreach ($items as $i => [$label, $type, $target, $url]) {
                    DB::table('menu_items')->insert(['menu_id' => $menuId, 'label' => $label, 'type' => $type, 'target_id' => $target, 'url' => $url, 'sort_order' => $i]);
                }
            }
        }
    }

    public function down(): void {}
};
