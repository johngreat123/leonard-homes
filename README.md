# Leonards Homes

The website, member area and staff admin for **Leonards Homes Limited**, a real-estate company in Ghana. Visitors browse properties, send enquiries and book (and pay for) property tours. Property owners post listings from their own member area. Staff manage the whole site from a role-based admin dashboard with live updates.

![Laravel](https://img.shields.io/badge/Laravel-12-FF2D20?logo=laravel&logoColor=white)
![PHP](https://img.shields.io/badge/PHP-8.2%2B-777BB4?logo=php&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL%20%2F%20MariaDB-supported-4479A1?logo=mysql&logoColor=white)
![Paystack](https://img.shields.io/badge/Payments-Paystack-0BA4DB)

---

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Online payments (Paystack)](#online-payments-paystack)
- [Scheduled tasks and commands](#scheduled-tasks-and-commands)
- [Media: images and video](#media-images-and-video)
- [Real-time updates](#real-time-updates)
- [Roles and permissions](#roles-and-permissions)
- [Security](#security)
- [Testing](#testing)
- [Deployment](#deployment)
- [Project structure](#project-structure)

---

## Features

### Public website
- **Search:** property search with filters (sale, rent, Airbnb, land), a header search panel, and clean URLs such as `/properties?type=sale`, `/property/12` and `/p/my-page`.
- **Property pages:** a photo gallery and lightbox, a map, a YouTube video or a photo video made automatically, similar listings, and **Enquire** / **Book a Tour** buttons.
- **Tour booking:**
  - **Capacity limits:** a most-tours-per-day and most-tours-per-time-slot setting; full days and slots are greyed out.
  - **Booking fee:** paid online through **Paystack** (Mobile Money and card), or on arrival.
- **Page builder:** pages built from blocks (hero, gallery, FAQ, forms, video, map and more), editable menus, and appearance settings for theme, colours and fonts.
- **Privacy and consent:** a consent-first cookie banner, privacy-friendly analytics, and Privacy, Cookies and Terms pages.
- **Anti-scam notice:** shown on the footer, property pages and payment screens.

### Member area (`/account`)
- **Accounts:** sign up, sign in and password reset.
- **Listings:** a 5-step "post a property" form with drag-and-drop photos and saved drafts. Owners can edit a listing, mark it sold or delete it.
- **Tours and payments:** **My booked tours**, with payment status, receipts, pay, reschedule and cancel.
- **Notifications:** a bell with live updates, and an inbox.

### Admin dashboard (`/admin`)
- **Sales:**
  - Leads & Enquiries and Tour Bookings, each with a week calendar, rescheduling and agent assignment.
  - **Payments:** a ledger of every booking-fee payment, attempt and refund, with totals and CSV export.
  - Properties, Listings for Review and Members.
- **Content:** Homepage Slides, Pages (block builder), Menus (drag-and-drop), Developments, Services, and the About page sections.
- **Marketing:** scheduled notifications to members, and popup promotions with view and click statistics.
- **Design:** Media Library, Appearance and Legal Pages.
- **System:** Users & Roles, Site Settings, Activity Log, and a hidden Developer › Access & Roles page.
- **Analytics:** visitors, sources, funnel, campaigns and regions of Ghana, with live visitor counts.
- **Interface:** live toasts and sounds for new enquiries, tours and payments, day / night mode, and a banner asking open tabs to reload after a new release.

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Laravel 12 (PHP 8.2+), JSON API under `/api` |
| Frontend | React 18 + React Router, three apps: `site`, `account`, `admin`, built with Vite 6 |
| Database | MySQL / MariaDB |
| Payments | Paystack (server-side initialise + verify, signed webhooks) |
| Real-time | Server-Sent Events, falling back to polling |
| Media | GD (WebP conversion), ffmpeg (video compression and photo videos) |
| Geolocation | DB-IP City Lite or MaxMind GeoLite2, looked up on your own server |

The server renders only a short HTML shell. It holds the SEO and Open Graph tags for each page, filled from the database, so link previews on WhatsApp and Facebook work. React renders everything else.

## Getting started

### Requirements
- PHP **8.2+** with `gd`, `zip`, `intl`, `fileinfo` and `pdo_mysql` enabled
- Composer 2
- Node.js **20+**
- MySQL 8 or MariaDB 10.4+
- Apache with `mod_rewrite` (XAMPP works), or Nginx
- *Optional:* ffmpeg, for video compression and photo videos

### Install (local, XAMPP on Windows)

```bash
git clone https://github.com/johngreat123/leonard-homes.git C:/xampp/htdocs/leonards
cd C:/xampp/htdocs/leonards

composer install
npm install

cp .env.example .env
php artisan key:generate
# Set DB_DATABASE / DB_USERNAME / DB_PASSWORD, APP_URL=http://localhost/leonards and ASSET_URL=/leonards

php artisan migrate
npm run build
```

Then open:

| App | URL |
|---|---|
| Website | `http://localhost/leonards/` |
| Member area | `http://localhost/leonards/account` |
| Admin | `http://localhost/leonards/admin` |

When no staff account exists yet, the admin sign-in screen offers **Create the first admin**.

**Notes:**
- `migrate` is safe to run on an existing database: it only adds new tables and columns.
- Restart Apache after enabling PHP extensions. Photo uploads need GD.
- `/leonards/.htaccess` forwards requests to `public/`, and Laravel handles every route. Old `.html` links redirect with a 301.

For front-end development, run `npm run dev`. The Content-Security-Policy is relaxed while the Vite dev server is running.

## Configuration

All settings live in `.env`. See `.env.example` for the full, commented list.

| Key | Purpose |
|---|---|
| `APP_URL`, `ASSET_URL` | Site address. `ASSET_URL=/leonards` on XAMPP, empty in production |
| `DB_*` | Database connection |
| `MAIL_*` | Outgoing mail (password resets, payment receipts). `log` writes mail to `storage/logs/laravel.log` |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Optional Cloudflare Turnstile bot check on public forms and sign-up |
| `TRUSTED_PROXY_IPS` | Proxy / Cloudflare IP ranges whose `X-Forwarded-For` header is trusted |
| `SSE_PER_IP`, `SSE_PUBLIC_MAX` | Caps on live-update connections (defaults 10 and 40) |
| `FFMPEG_PATH` | Path to `ffmpeg`. Auto-detected if empty |
| `GEOIP_DB`, `MAXMIND_LICENSE_KEY` | Visitor location database |
| `BACKUP_DIR` | Where database backups are kept (checked by the security check) |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET` | Fallback only. Keys are normally entered in the admin (see below) |

Business settings are edited in **Admin › Site Settings**, not in `.env`. They cover contact details and social links, tour hours, blocked days, booking capacity, the booking fee, property handlers, the owner campaign and privacy.

## Online payments (Paystack)

Tour bookings can charge a **booking fee**, paid online with Mobile Money or card through Paystack, or on arrival.

### Connecting Paystack
1. In the Paystack dashboard, go to **Settings › API Keys & Webhooks** and copy the **Secret key**:
   - `sk_test_…` for testing;
   - `sk_live_…` for real payments, available once the business is activated.
2. In **Admin › Site Settings › Booking fee & payments**, paste the key and save.
   - The key is checked with Paystack, then stored **encrypted** with `APP_KEY`.
   - Only a masked form (`sk_live_••••1234`) is ever shown.
   - The public key and restricted (`rk_`) keys are not used.
3. Copy the **Webhook URL** shown on that card (`{APP_URL}/api/payments/paystack/webhook`) into Paystack's **Webhook URL** field. Webhooks need a public HTTPS address.
4. *Optional:* generate a **webhook signing secret** (`whsec_…`) in Paystack and paste it on the same card.

### How a payment works
1. **Fee is fixed at booking.** The booking stores its own fee amount when it is made. Amounts sent by the browser are ignored, and later fee changes never affect existing bookings.
2. **Checkout.** **Pay now** opens a Paystack checkout with a unique reference (`LHT-<booking>-<random>`). Each attempt is a row in `tour_payments`, and the database allows only one *paid* attempt per booking.
3. **Verification.** The customer returns to `/tour/payment`. The server verifies the transaction with Paystack and marks it paid only if the status, amount and currency (GHS) all match.
4. **Webhook.** The signed `charge.success` webhook runs the same check. Unsigned or invalid requests are rejected with 401.
5. **Counted once.** Confirmation runs inside a locked transaction, so it is counted, notified and emailed exactly once. A second successful charge is kept as *duplicate* so it can be refunded.
6. **Recorded by staff.** Staff can record a payment as paid, waived or refunded, with a required note that goes to the Activity Log. Refunds themselves are made in the Paystack dashboard.

### Testing in Test Mode
With an `sk_test_` key, the site shows a **Test mode** notice. Real Mobile Money numbers are declined, so use Paystack's test details:

| Method | Details |
|---|---|
| Mobile Money | MTN, `055 123 4987` (no PIN or OTP) |
| Card | `4084 0840 8408 4081`, any future expiry date, CVV `408`, PIN `0000`, OTP `123456` |

On `localhost`, payments are confirmed through the return page because Paystack cannot reach the webhook.

## Scheduled tasks and commands

Run the Laravel scheduler every minute:

```bash
# Linux cron
* * * * * cd /path/to/site && php artisan schedule:run >> /dev/null 2>&1
```

On Windows, create a Task Scheduler task with:
- **Program:** `C:\xampp\php\php.exe`
- **Arguments:** `artisan schedule:run`
- **Start in:** the project folder

| Command | Schedule | What it does |
|---|---|---|
| `lh:cleanup` | daily 03:15 | Deletes old live events, full IPs (>30 days), raw analytics (>13 months, after monthly totals), old consent records and old reset tokens |
| `lh:geoip [--backfill]` | monthly | Downloads or refreshes the visitor-location database. `--backfill` locates earlier visits |
| `lh:slideshows` | every 5 min | Builds the automatic photo videos for listings |
| *(notifications)* | every minute | Sends scheduled member notifications |
| `lh:webp [--dry-run]` | manual | Converts legacy JPG images to local WebP |
| `lh:developer <email> [--remove]` | manual | Grants or removes the hidden Developer role |
| `lh:security-check [--no-http] [--no-audit]` | manual | Production readiness report (see [Deployment](#deployment)) |

If no scheduler is configured, the clean-up job still runs at most once a day when a staff member signs in.

## Media: images and video

- **Images** (JPG, PNG or WebP, up to 8 MB):
  - checked with `finfo`;
  - re-encoded with GD to **WebP** (up to 1600 px wide, plus a 400 px thumbnail);
  - given a random name and stored in `public/uploads/`, where script execution is blocked.
- **Videos:** compressed with ffmpeg to H.264 MP4 (up to 1280 px wide, faststart) with a WebP poster image. Without ffmpeg, MP4 and WebM files up to 25 MB are stored as they are.
- **Photo videos:** every listing with two or more photos gets an automatic 1280×720 slideshow video with transitions.
- **ffmpeg:** the `ffmpeg-9.1/` folder contains source code only. Put a ready-made build at `ffmpeg-9.1/bin/ffmpeg.exe`, or set `FFMPEG_PATH`.

## Real-time updates

Live updates use Server-Sent Events. Each connection lasts about 55 seconds and resumes from `Last-Event-ID`. If streaming is blocked, the apps poll every 30 seconds instead.

| Stream | Audience |
|---|---|
| `/api/admin/stream` | Staff, filtered by role (agents see only their own leads and tours) |
| `/api/account/stream` | A member's own listings, enquiries and tours |
| `/api/stream/public` | Property status, menus, pages, appearance, live visitor count |

**Hosting notes:**
- Set `max_execution_time` to 70 seconds or more.
- Allow enough PHP workers, for example `pm.max_children` of 20 or more.
- On Nginx, set `proxy_buffering off; gzip off;` for `/api/*stream*`.
- Don't use `php artisan serve` to test real-time locally, because it serves one request at a time.

## Roles and permissions

| Section | Super Admin | Manager | Agent | Marketing |
|---|:-:|:-:|:-:|:-:|
| Dashboard, Leads, Tour Bookings, Payments, Properties | ✓ | ✓ | own items only | dashboard only |
| Listings for Review, Members | ✓ | ✓ | | |
| Homepage Slides, Developments | ✓ | ✓ | | ✓ |
| Services, Team, Values, How We Work | ✓ | | | ✓ |
| Pages, Menus, Appearance, Site Settings | ✓ | | | ✓ |
| Legal Pages, Analytics, Media Library | ✓ | ✓ | | ✓ |
| Users & Roles | ✓ | | | |
| Activity Log | ✓ | ✓ | | |

Permissions are enforced on the server in `app/Support/Perms.php`. The admin menu copies them in `resources/js/admin/sections.js`.

- **Booking fee and Paystack keys:** only a Super Admin or Manager can change the booking fee, and only a Super Admin can manage the Paystack keys.
- **Agents:** an agent sees an owner's contact details only for properties they handle.
- **Developer:** a hidden **Developer** account (`php artisan lh:developer`) has full access and can edit the role permission matrix.

## Security

- **Database queries:** the query builder with prepared statements, and whitelisted tables and columns.
- **CSRF:** protection on every write, except the analytics beacon (rate-limited), promotion counters (accepted only from this site's own pages) and the HMAC-signed Paystack webhook.
- **Sessions:** separate session cookies for the website, members and staff, all HttpOnly and `Secure` on HTTPS. The session is regenerated at sign-in, and reset tokens are hashed.
- **Sign-in protection:**
  - limits per email and IP, per IP, and per account;
  - failed staff sign-ins are logged, and managers get an alert when an account is locked;
  - sign-up doesn't reveal whether an email is already registered.
- **Browser headers:** a strict Content-Security-Policy, HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` and COOP.
- **Uploads:** checked for file type, size and pixel count, then re-encoded. Rich text is sanitised on the server.
- **Privacy:** visitor IPs are anonymised and never sent to third parties. Analytics run only after cookie consent.
- **Secrets:** no secrets in front-end code. The Paystack key is encrypted at rest and masked everywhere.

## Testing

Tests run against a separate, empty database. `tests/TestCase.php` refuses any database whose name doesn't end in `_test`.

```sql
CREATE DATABASE leonards_homes_test;
```

```bash
php artisan test
```

Paystack calls are faked with `Http::fake()`, so the tests never touch the network. The suite covers:
- tour booking capacity;
- the full payment flow: checkout, verification, webhook signatures, duplicates, and staff recording a payment;
- the admin Payments ledger.

## Deployment

1. **Document root:** point the domain's document root at **`public/`**.
2. **`.env`:** set:
   - `APP_ENV=production`, `APP_DEBUG=false` and `LOG_LEVEL=warning`;
   - `APP_URL=https://your-domain` and an empty `ASSET_URL`;
   - a dedicated database user with a strong password;
   - `MAIL_*`.
3. **Build and cache:**
   ```bash
   composer install --no-dev --optimize-autoloader
   npm ci && npm run build
   php artisan migrate --force
   php artisan config:cache && php artisan route:cache && php artisan view:cache
   ```
4. **HTTPS:** enable it and redirect HTTP to HTTPS. Behind Cloudflare or another proxy, set `TRUSTED_PROXY_IPS`.
5. **Scheduler and backups:** set up the scheduler, plus daily backups of the database (into `BACKUP_DIR`) and `public/uploads/`.
6. **Paystack:** add the live webhook URL in the Paystack dashboard.
7. **Security check:** run it after every deploy:
   ```bash
   php artisan lh:security-check
   ```
   It reports PASS / WARN / FAIL for:
   - environment and debug settings, `APP_KEY` and the database user;
   - HTTPS, Turnstile and proxy settings;
   - scheduler heartbeat and backup age;
   - whether `.env` and the logs can be reached from the web;
   - stray executables and `composer audit`.

   It exits with code 1 on any failure, so deploy scripts can stop on it.

**Go-live checklist**
- [ ] `lh:security-check` shows no FAIL
- [ ] `APP_DEBUG=false`, and a fresh `APP_KEY` kept secret (it also encrypts the Paystack key)
- [ ] The database user is not `root`, and phpMyAdmin and port 3306 are not exposed
- [ ] `https://your-domain/.env` and `/storage/logs/laravel.log` return 403 or 404
- [ ] Turnstile keys are set
- [ ] Super Admin and Developer accounts use long, unique passwords
- [ ] Backups run daily and are copied off the server
- [ ] The Paystack live key is connected, the webhook URL is set and a GH₵ 1 test payment succeeded
- [ ] The legal pages have been reviewed by a lawyer

## Project structure

```
app/
  Console/Commands/     lh:* maintenance commands
  Http/Controllers/     Public API, payments, member area (Account/) and admin (Admin/)
  Http/Middleware/      Security headers, auth guards
  Support/              Domain logic: Perms, Settings, TourPayments, TourCapacity, LoginGuard, Notify, Slideshow…
database/migrations/    Schema (safe to run on an existing database)
resources/
  js/site/              Public website (React)
  js/account/           Member area (React)
  js/admin/             Admin dashboard (React)
  js/shared/            API client, UI kit, real-time, theme, update banner
  css/                  Stylesheets per app
  views/shell.blade.php HTML shell with server-rendered SEO tags
routes/web.php          Web and /api routes
routes/console.php      Scheduler
tests/Feature/          Feature tests
public/uploads/         User uploads (not committed)
_legacy/                Previous static website, kept for reference only
```
