<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The original Leonards Homes tables (from _legacy/database/schema.sql).
 * If the database was already imported, existing tables and data are kept as they are.
 * On a fresh database the tables are created with the same starter content.
 */
return new class extends Migration
{
    public function up(): void
    {
        $fresh = !Schema::hasTable('properties');
        $sql = [
            'users' => "CREATE TABLE users (
                id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, email VARCHAR(150) NOT NULL UNIQUE,
                role ENUM('super_admin','manager','agent','marketing') NOT NULL DEFAULT 'agent',
                password_hash VARCHAR(255) NOT NULL, active TINYINT(1) NOT NULL DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            'settings' => "CREATE TABLE settings (key_name VARCHAR(50) PRIMARY KEY, value TEXT) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            'properties' => "CREATE TABLE properties (
                id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(200) NOT NULL,
                type ENUM('sale','rent','airbnb','land') NOT NULL DEFAULT 'sale', location VARCHAR(200), price DECIMAL(14,2) NULL,
                beds VARCHAR(10), baths VARCHAR(10), furnishing VARCHAR(60),
                status ENUM('available','reserved','sold','rented','hidden') NOT NULL DEFAULT 'available',
                featured TINYINT(1) NOT NULL DEFAULT 0, image VARCHAR(500), description TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX (status, featured)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            'leads' => "CREATE TABLE leads (
                id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, phone VARCHAR(30) NOT NULL, email VARCHAR(150),
                interest VARCHAR(60), property VARCHAR(200), message TEXT, source VARCHAR(30) DEFAULT 'website',
                status ENUM('new','contacted','viewing','closed','lost') NOT NULL DEFAULT 'new', assigned_to INT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX (status), INDEX (created_at),
                FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            'developments' => "CREATE TABLE developments (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(200) NOT NULL, category VARCHAR(80),
                image VARCHAR(500), sort_order INT DEFAULT 0, active TINYINT(1) DEFAULT 1) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            'services' => "CREATE TABLE services (id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(120) NOT NULL, description TEXT,
                icon VARCHAR(20) DEFAULT 'home', sort_order INT DEFAULT 0, active TINYINT(1) DEFAULT 1) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            'team' => "CREATE TABLE team (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, role VARCHAR(120), bio TEXT,
                photo VARCHAR(500), sort_order INT DEFAULT 0, active TINYINT(1) DEFAULT 1) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            'company_values' => "CREATE TABLE company_values (id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(120) NOT NULL, description TEXT,
                sort_order INT DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            'methods' => "CREATE TABLE methods (id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(120) NOT NULL, description TEXT,
                image VARCHAR(500), sort_order INT DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            'activity_log' => "CREATE TABLE activity_log (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NULL, action VARCHAR(30), entity VARCHAR(40),
                entity_id INT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        ];
        foreach ($sql as $table => $create) {
            if (!Schema::hasTable($table)) DB::statement($create);
        }
        if ($fresh) $this->seed();
    }

    private function seed(): void
    {
        $img = 'https://leonardshomes.com/wp-content/uploads/';
        $settings = [
            'company_name' => 'Leonards Homes', 'phone1' => '+233 30 254 4708', 'phone2' => '+233 57 482 5365',
            'whatsapp' => '233574825365', 'email' => 'info@leonardshomes.com',
            'address' => 'Behind Ahobrase Plaza, Klu Nye Adjeley Street, Otinshie, East Legon, Accra',
            'facebook' => 'https://web.facebook.com/profile.php?id=100090012108903', 'instagram' => 'https://www.instagram.com/leonardshomeslimited/',
            'youtube' => 'https://www.youtube.com/@leonardshomes', 'tiktok' => 'https://www.tiktok.com/@leonardshomes',
            'hero_title' => 'Your dream home, built and delivered with care.',
            'hero_subtitle' => 'Buy, rent, build or manage property in Ghana with a community-focused team of engineers, architects, designers and property experts, from your first consultation to the day we hand you the keys.',
            'hero_image' => $img . '2025/02/lhl-devt-site.jpg',
            'about_title' => 'Building Dreams, One Brick at a Time',
            'about_intro' => 'Leonards Homes is a community-focused real estate and construction firm committed to delivering exceptional service and craftsmanship. Using modern technologies and quality materials, our team of engineers, architects, designers, interior decorators and artists partners with you every step of the way, from your first consultation to the moment we hand you the keys.',
            'about_image1' => $img . '2025/01/WhatsApp-Image-2025-01-06-at-10.44.53_b1666ee5.jpg',
            'about_image2' => $img . '2025/01/WhatsApp-Image-2025-01-06-at-10.44.53_57455aa3.jpg',
            'vision' => 'To be a leading community-focused real estate and construction company, building sustainable homes and developments that last for generations and help people and families thrive.',
            'mission' => "To turn our clients' dream homes into reality by combining advanced technology, innovative design and high-quality craftsmanship, while building community and trust on every project.",
        ];
        foreach ($settings as $k => $v) DB::table('settings')->insertOrIgnore(['key_name' => $k, 'value' => $v]);

        $p = fn ($t, $ty, $l, $b, $f, $i, $d) => ['title' => $t, 'type' => $ty, 'location' => $l, 'beds' => $b, 'furnishing' => $f, 'featured' => 1, 'image' => $img . 'classified-listing/2025/02/' . $i, 'description' => $d];
        DB::table('properties')->insert([
            $p('4.5-Bedroom Townhouse', 'sale', 'Gated estate, East Legon', '4.5', 'Semi-furnished', 'IMG-20250131-WA0051.jpg', 'Semi-furnished townhouse in a secure gated estate.'),
            $p('4-Bedroom House', 'sale', 'East Legon, Accra', '4', 'Semi-furnished', 'IMG-20250131-WA0045.jpg', 'Semi-furnished family house in East Legon.'),
            $p('Family Home (sample)', 'rent', 'Accra', '3', '', 'IMG-20250131-WA0040.jpg', 'Sample listing: edit in the admin dashboard.'),
            $p('Short-Stay Apartment (sample)', 'airbnb', 'Accra', '2', 'Furnished', 'IMG-20250131-WA0036.jpg', 'Sample listing: edit in the admin dashboard.'),
            $p('Modern Apartment (sample)', 'rent', 'Accra', '2', 'Furnished', 'IMG-20250131-WA0048.jpg', 'Sample listing: edit in the admin dashboard.'),
            $p('Serviced Studio (sample)', 'airbnb', 'Accra', '1', 'Furnished', 'IMG-20250131-WA0034.jpg', 'Sample listing: edit in the admin dashboard.'),
        ]);
        DB::table('services')->insert([
            ['title' => 'Property Sales & Rentals', 'description' => 'Residential and commercial properties, from single-family homes to townhouses, ready to move into.', 'icon' => 'home', 'sort_order' => 1],
            ['title' => 'Custom Builds & Construction', 'description' => 'Engineers, architects and designers bring your dream home to life with quality craftsmanship.', 'icon' => 'build', 'sort_order' => 2],
            ['title' => 'Land Acquisition & Registration', 'description' => 'Verified land with full support through documentation and registration.', 'icon' => 'map', 'sort_order' => 3],
            ['title' => 'Airbnb & Hostel Services', 'description' => 'Comfortable short stays and executive hostel accommodation, fully managed.', 'icon' => 'key', 'sort_order' => 4],
            ['title' => 'Property Management', 'description' => 'Cleaning, fumigation, furnishing and maintenance that keep your property in top condition.', 'icon' => 'tool', 'sort_order' => 5],
            ['title' => 'Development Projects', 'description' => 'Sustainable solutions for government, private and international development projects.', 'icon' => 'city', 'sort_order' => 6],
        ]);
        DB::table('developments')->insert([
            ['name' => 'Agenda 111', 'category' => 'Government project', 'image' => $img . '2025/02/lhl-devt-site.jpg', 'sort_order' => 1],
            ['name' => 'Serwaa Heights Executive Hostel', 'category' => 'Hospitality', 'image' => $img . '2025/02/IMG-20250131-WA0024.jpg', 'sort_order' => 2],
            ['name' => 'Private Residential Development', 'category' => 'Residential', 'image' => $img . 'classified-listing/2025/02/IMG-20250131-WA0050.jpg', 'sort_order' => 3],
        ]);
        DB::table('team')->insert([
            ['name' => 'Riffath-Yakub Abubakar', 'role' => 'Head, Business Development', 'bio' => 'Drives growth by finding new business opportunities, building partnerships and maintaining stakeholder relationships.', 'photo' => $img . '2025/02/Riffath-Yakub-1.jpg', 'sort_order' => 1],
            ['name' => 'Prosper Amewuzah', 'role' => 'Head, Logistics & Procurement', 'bio' => 'Over seven years of experience overseeing supply chain, procurement, logistics, compliance and supplier relationships.', 'photo' => $img . '2025/02/Prosper.jpg', 'sort_order' => 2],
            ['name' => 'Patricia Ayirebi', 'role' => 'Property Management Administrator', 'bio' => '', 'photo' => $img . '2025/02/patricia-leonardshomes.jpg', 'sort_order' => 3],
            ['name' => 'Belinda A. Bukari', 'role' => 'Administrator, Logistics & Procurement', 'bio' => 'Supports administrative functions across logistics and procurement.', 'photo' => $img . '2024/11/Belinda-scaled.jpg', 'sort_order' => 4],
        ]);
        DB::table('company_values')->insert([
            ['title' => 'Quality Craftsmanship', 'description' => 'Every home is built with care, the right materials and attention to detail.', 'sort_order' => 1],
            ['title' => 'Community First', 'description' => 'We build homes and developments that help people and families thrive.', 'sort_order' => 2],
            ['title' => 'Trust & Integrity', 'description' => 'Honest advice and transparent dealings on every project.', 'sort_order' => 3],
            ['title' => 'Innovation', 'description' => 'Modern technology and design that deliver more value to our clients.', 'sort_order' => 4],
        ]);
        DB::table('methods')->insert([
            ['title' => 'Construction & Civil Works', 'description' => 'From foundations to finishing, delivered by our engineers and site teams.', 'image' => $img . '2022/02/civil-works.png', 'sort_order' => 1],
            ['title' => 'Procurement & Supply', 'description' => 'Reliable sourcing of quality building materials, on time and on budget.', 'image' => $img . '2022/02/procurement.png', 'sort_order' => 2],
        ]);
    }

    public function down(): void
    {
        // The original tables are never dropped automatically (they hold live business data).
    }
};
