-- ==========================================================
-- Leonards Homes — database schema + starter content
-- Import in phpMyAdmin (Import tab) or: mysql -u root < schema.sql
-- ==========================================================
CREATE DATABASE IF NOT EXISTS leonards_homes CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE leonards_homes;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  role ENUM('super_admin','manager','agent','marketing') NOT NULL DEFAULT 'agent',
  password_hash VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE settings (
  key_name VARCHAR(50) PRIMARY KEY,
  value TEXT
);

CREATE TABLE properties (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  type ENUM('sale','rent','airbnb','land') NOT NULL DEFAULT 'sale',
  location VARCHAR(200),
  price DECIMAL(14,2) NULL,
  beds VARCHAR(10), baths VARCHAR(10),
  furnishing VARCHAR(60),
  status ENUM('available','reserved','sold','rented','hidden') NOT NULL DEFAULT 'available',
  featured TINYINT(1) NOT NULL DEFAULT 0,
  image VARCHAR(500),
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (status, featured)
);

CREATE TABLE leads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(150),
  interest VARCHAR(60),
  property VARCHAR(200),
  message TEXT,
  source VARCHAR(30) DEFAULT 'website',
  status ENUM('new','contacted','viewing','closed','lost') NOT NULL DEFAULT 'new',
  assigned_to INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (status), INDEX (created_at),
  FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE developments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(80),
  image VARCHAR(500),
  sort_order INT DEFAULT 0,
  active TINYINT(1) DEFAULT 1
);

CREATE TABLE services (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  description TEXT,
  icon VARCHAR(20) DEFAULT 'home',
  sort_order INT DEFAULT 0,
  active TINYINT(1) DEFAULT 1
);

CREATE TABLE team (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(120),
  bio TEXT,
  photo VARCHAR(500),
  sort_order INT DEFAULT 0,
  active TINYINT(1) DEFAULT 1
);

CREATE TABLE company_values (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  description TEXT,
  sort_order INT DEFAULT 0
);

CREATE TABLE methods (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  description TEXT,
  image VARCHAR(500),
  sort_order INT DEFAULT 0
);

CREATE TABLE activity_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  action VARCHAR(30),
  entity VARCHAR(40),
  entity_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- ---------- Starter content (edit everything later in the admin dashboard) ----------
SET @img = 'https://leonardshomes.com/wp-content/uploads/';

INSERT INTO settings (key_name, value) VALUES
('company_name','Leonards Homes'),
('phone1','+233 30 254 4708'),
('phone2','+233 57 482 5365'),
('whatsapp','233574825365'),
('email','info@leonardshomes.com'),
('address','Behind Ahobrase Plaza, Klu Nye Adjeley Street, Otinshie, East Legon, Accra'),
('facebook','https://web.facebook.com/profile.php?id=100090012108903'),
('instagram','https://www.instagram.com/leonardshomeslimited/'),
('youtube','https://www.youtube.com/@leonardshomes'),
('tiktok','https://www.tiktok.com/@leonardshomes'),
('hero_title','Your dream home, built and delivered with care.'),
('hero_subtitle','Buy, rent, build or manage property in Ghana with a community-focused team of engineers, architects, designers and property experts, from your first consultation to the day we hand you the keys.'),
('hero_image', CONCAT(@img,'2025/02/lhl-devt-site.jpg')),
('about_title','Building Dreams, One Brick at a Time'),
('about_intro','Leonards Homes is a community-focused real estate and construction firm committed to delivering exceptional service and craftsmanship. Using modern technologies and quality materials, our team of engineers, architects, designers, interior decorators and artists partners with you every step of the way, from your first consultation to the moment we hand you the keys.'),
('about_image1', CONCAT(@img,'2025/01/WhatsApp-Image-2025-01-06-at-10.44.53_b1666ee5.jpg')),
('about_image2', CONCAT(@img,'2025/01/WhatsApp-Image-2025-01-06-at-10.44.53_57455aa3.jpg')),
('vision','To be a leading community-focused real estate and construction company, building sustainable homes and developments that last for generations and help people and families thrive.'),
('mission','To turn our clients'' dream homes into reality by combining advanced technology, innovative design and high-quality craftsmanship, while building community and trust on every project.');

INSERT INTO properties (title, type, location, beds, furnishing, featured, image, description) VALUES
('4.5-Bedroom Townhouse','sale','Gated estate, East Legon','4.5','Semi-furnished',1, CONCAT(@img,'classified-listing/2025/02/IMG-20250131-WA0051.jpg'),'Semi-furnished townhouse in a secure gated estate.'),
('4-Bedroom House','sale','East Legon, Accra','4','Semi-furnished',1, CONCAT(@img,'classified-listing/2025/02/IMG-20250131-WA0045.jpg'),'Semi-furnished family house in East Legon.'),
('Family Home (sample)','rent','Accra','3','',1, CONCAT(@img,'classified-listing/2025/02/IMG-20250131-WA0040.jpg'),'Sample listing: edit in the admin dashboard.'),
('Short-Stay Apartment (sample)','airbnb','Accra','2','Furnished',1, CONCAT(@img,'classified-listing/2025/02/IMG-20250131-WA0036.jpg'),'Sample listing: edit in the admin dashboard.'),
('Modern Apartment (sample)','rent','Accra','2','Furnished',1, CONCAT(@img,'classified-listing/2025/02/IMG-20250131-WA0048.jpg'),'Sample listing: edit in the admin dashboard.'),
('Serviced Studio (sample)','airbnb','Accra','1','Furnished',1, CONCAT(@img,'classified-listing/2025/02/IMG-20250131-WA0034.jpg'),'Sample listing: edit in the admin dashboard.');

INSERT INTO services (title, description, icon, sort_order) VALUES
('Property Sales & Rentals','Residential and commercial properties, from single-family homes to townhouses, ready to move into.','home',1),
('Custom Builds & Construction','Engineers, architects and designers bring your dream home to life with quality craftsmanship.','build',2),
('Land Acquisition & Registration','Verified land with full support through documentation and registration.','map',3),
('Airbnb & Hostel Services','Comfortable short stays and executive hostel accommodation, fully managed.','key',4),
('Property Management','Cleaning, fumigation, furnishing and maintenance that keep your property in top condition.','tool',5),
('Development Projects','Sustainable solutions for government, private and international development projects.','city',6);

INSERT INTO developments (name, category, image, sort_order) VALUES
('Agenda 111','Government project', CONCAT(@img,'2025/02/lhl-devt-site.jpg'),1),
('Serwaa Heights Executive Hostel','Hospitality', CONCAT(@img,'2025/02/IMG-20250131-WA0024.jpg'),2),
('Private Residential Development','Residential', CONCAT(@img,'classified-listing/2025/02/IMG-20250131-WA0050.jpg'),3);

INSERT INTO team (name, role, bio, photo, sort_order) VALUES
('Riffath-Yakub Abubakar','Head, Business Development','Drives growth by finding new business opportunities, building partnerships and maintaining stakeholder relationships.', CONCAT(@img,'2025/02/Riffath-Yakub-1.jpg'),1),
('Prosper Amewuzah','Head, Logistics & Procurement','Over seven years of experience overseeing supply chain, procurement, logistics, compliance and supplier relationships.', CONCAT(@img,'2025/02/Prosper.jpg'),2),
('Patricia Ayirebi','Property Management Administrator','', CONCAT(@img,'2025/02/patricia-leonardshomes.jpg'),3),
('Belinda A. Bukari','Administrator, Logistics & Procurement','Supports administrative functions across logistics and procurement.', CONCAT(@img,'2024/11/Belinda-scaled.jpg'),4);

-- Suggested values drawn from the company's own mission wording: confirm or edit with management
INSERT INTO company_values (title, description, sort_order) VALUES
('Quality Craftsmanship','Every home is built with care, the right materials and attention to detail.',1),
('Community First','We build homes and developments that help people and families thrive.',2),
('Trust & Integrity','Honest advice and transparent dealings on every project.',3),
('Innovation','Modern technology and design that deliver more value to our clients.',4);

INSERT INTO methods (title, description, image, sort_order) VALUES
('Construction & Civil Works','From foundations to finishing, delivered by our engineers and site teams.', CONCAT(@img,'2022/02/civil-works.png'),1),
('Procurement & Supply','Reliable sourcing of quality building materials, on time and on budget.', CONCAT(@img,'2022/02/procurement.png'),2);
