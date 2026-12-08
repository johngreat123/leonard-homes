# Leonards Homes

The website and management platform for **Leonards Homes Limited**, a real-estate company in Ghana.

![Laravel](https://img.shields.io/badge/Laravel-12-FF2D20?logo=laravel&logoColor=white)
![PHP](https://img.shields.io/badge/PHP-8.2%2B-777BB4?logo=php&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![MySQL](https://img.shields.io/badge/MySQL-supported-4479A1?logo=mysql&logoColor=white)
![Paystack](https://img.shields.io/badge/Payments-Paystack-0BA4DB)

## Overview

- **Website:** browse properties for sale, rent, Airbnb stays and land. Send enquiries and book property tours.
- **Online payments:** pay tour booking fees with Mobile Money or card through Paystack.
- **Member area:** property owners post and manage their listings, and follow their tours.
- **Admin dashboard:** staff manage leads, tours, payments, listings and site content, with live updates and role-based access.

## Built with

Laravel 12 · React 18 · Vite · MySQL · Paystack

## Getting started

Requires PHP 8.2+, Composer, Node.js 20+ and MySQL.

```bash
composer install
npm install
cp .env.example .env
php artisan key:generate
php artisan migrate
npm run build
```

Set your database details in `.env` before you run the migrations.

## Tests

```bash
php artisan test
```

---

© Leonards Homes Limited
