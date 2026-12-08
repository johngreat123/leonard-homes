<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Owner campaign: "Sell or let your property" page (with the owner lead form), menu links,
 * homepage band settings and a ready-made owner promotion (switched off: turn it on in Admin › Promotions).
 */
return new class extends Migration
{
    private const IMG = 'https://leonardshomes.com/wp-content/uploads/2025/02/lhl-devt-site.jpg';

    private function style(string $bg, string $anchor = '', string $align = 'left', string $anim = 'fade'): array
    {
        return ['background' => $bg, 'align' => $align, 'spacing' => 'medium', 'animation' => $anim, 'mobile' => true, 'desktop' => true, 'anchor' => $anchor];
    }

    public function up(): void
    {
        if (!DB::table('pages')->where('slug', 'list-your-property')->exists()) {
            $sections = [
                ['id' => 'o1', 'type' => 'hero', 'data' => ['title' => 'Sell, rent or manage your property with Leonards Homes',
                    'subtitle' => 'Free valuation, professional marketing and verified buyers and tenants. Our team negotiates and handles the paperwork, so you never deal with strangers.',
                    'image' => self::IMG, 'images' => [], 'button_label' => 'Get a free valuation', 'button_url' => '#owner-form'],
                    'style' => ['background' => 'image', 'align' => 'left', 'spacing' => 'large', 'animation' => 'fade', 'mobile' => true, 'desktop' => true, 'anchor' => '']],
                ['id' => 'o2', 'type' => 'stats', 'data' => ['heading' => '', 'items' => [
                    ['value' => 10, 'suffix' => '+', 'label' => 'Years in Accra real estate'], ['value' => 500, 'suffix' => '+', 'label' => 'Happy clients'],
                    ['value' => 100, 'suffix' => '%', 'label' => 'Verified buyers and tenants'], ['value' => 0, 'suffix' => '', 'label' => 'Cost to list with us (GH₵)']]],
                    'style' => $this->style('white', '', 'center')],
                ['id' => 'o3', 'type' => 'richtext', 'data' => ['heading' => 'How it works', 'html' =>
                    '<ol><li><strong>Tell us about your property</strong> with the form below, or call / WhatsApp us.</li>'
                    . '<li><strong>Free valuation:</strong> an agent visits, advises on price and prepares the listing.</li>'
                    . '<li><strong>We market it:</strong> photos, video, our website and social media.</li>'
                    . '<li><strong>We handle buyers and tenants:</strong> enquiries, viewings and negotiation go to our sales team, never to you.</li>'
                    . '<li><strong>Safe paperwork:</strong> agreements, title checks and handover, with you updated at every step.</li></ol>'],
                    'style' => $this->style('ice', 'how-it-works', 'left', 'slide')],
                ['id' => 'o4', 'type' => 'owner_form', 'data' => ['heading' => 'Tell us about your property', 'eyebrow' => 'For property owners',
                    'side_title' => 'Let us sell, rent or manage it for you', 'side_text' => 'Tell us about your property and our team will call you with a free valuation and a plan.',
                    'points' => [], 'service' => 'Sell my property'], 'style' => $this->style('white', 'owner-form')],
                ['id' => 'o5', 'type' => 'faq', 'data' => ['heading' => 'Questions from owners', 'items' => [
                    ['q' => 'How much does it cost?', 'a' => '<p>Listing and valuation are free. We agree a commission (sales) or a management fee (rentals and Airbnb) with you before we start, in writing.</p>'],
                    ['q' => 'Will buyers contact me directly?', 'a' => '<p>No. Every enquiry, viewing and offer goes to our sales team. We call you when there is a serious offer or anything to agree.</p>'],
                    ['q' => 'Which documents do I need?', 'a' => '<p>Proof of ownership (land title, indenture or lease) and a valid ID. Our team will guide you if anything is missing.</p>'],
                    ['q' => 'Can I list it myself instead?', 'a' => '<p>Yes. <a href="/account/post">Create a free member account</a> and post it in five steps. Our team reviews it before it goes live.</p>'],
                ]], 'style' => $this->style('ice', 'faq')],
            ];
            DB::table('pages')->insert([
                'slug' => 'list-your-property', 'title' => 'Sell or Let Your Property', 'type' => 'custom', 'status' => 'published',
                'sections' => json_encode($sections, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
                'meta_title' => 'Sell, Rent or Manage Your Property in Accra | Leonards Homes',
                'meta_description' => 'Free valuation, professional marketing and verified buyers and tenants. Leonards Homes sells, rents and manages property in Accra.',
                'show_in_menu' => 0, 'version' => 1, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }

        // Menu links: under "Properties" (desktop + mobile) and in the first footer column
        $link = fn ($menuId, $parent, $label, $sort) => DB::table('menu_items')->where('menu_id', $menuId)->where('target_id', 'list-your-property')->exists() ? null
            : DB::table('menu_items')->insert(['menu_id' => $menuId, 'parent_id' => $parent, 'label' => $label, 'type' => 'page', 'target_id' => 'list-your-property',
                'url' => null, 'open_in_new_tab' => 0, 'style' => 'link', 'visible' => 1, 'sort_order' => $sort]);
        foreach (['header', 'mobile'] as $loc) {
            $menu = DB::table('menus')->where('location', $loc)->value('id');
            if (!$menu) continue;
            $parent = DB::table('menu_items')->where('menu_id', $menu)->whereNull('parent_id')->where('url', '/properties')->value('id');
            $sort = $parent ? (int) DB::table('menu_items')->where('parent_id', $parent)->max('sort_order') + 1 : 99;
            $link($menu, $parent, 'Sell or Let Your Property', $sort);
        }
        if ($f1 = DB::table('menus')->where('location', 'footer_1')->value('id')) {
            DB::table('menu_items')->where('menu_id', $f1)->where('sort_order', '>=', 3)->increment('sort_order');
            $link($f1, null, 'Sell or Let Your Property', 3);
        }

        foreach (['owner_cta_enabled' => '1', 'owner_cta_title' => '', 'owner_cta_text' => ''] as $k => $v) {
            DB::table('settings')->insertOrIgnore(['key_name' => $k, 'value' => $v]);
        }

        if (!DB::table('promotions')->where('title', 'Own a property? Let us sell or rent it for you')->exists()) {
            DB::table('promotions')->insert([
                'title' => 'Own a property? Let us sell or rent it for you',
                'description' => '<p>Free valuation, professional photos and video, and verified buyers and tenants. <strong>Our team handles every viewing and negotiation.</strong></p>',
                'images' => json_encode([self::IMG], JSON_UNESCAPED_SLASHES), 'button_label' => 'Get a free valuation', 'button_url' => '/p/list-your-property#owner-form',
                'placement' => 'both', 'frequency' => 'daily', 'delay_seconds' => 8, 'active' => 0, 'priority' => 0, 'created_at' => now(),
            ]);
        }
        foreach (['lh_settings', 'lh_menus', 'lh_site'] as $k) Cache::forget($k);
    }

    public function down(): void
    {
        DB::table('menu_items')->where('target_id', 'list-your-property')->delete();
        DB::table('pages')->where('slug', 'list-your-property')->delete();
        DB::table('promotions')->where('title', 'Own a property? Let us sell or rent it for you')->delete();
        DB::table('settings')->whereIn('key_name', ['owner_cta_enabled', 'owner_cta_title', 'owner_cta_text'])->delete();
    }
};
