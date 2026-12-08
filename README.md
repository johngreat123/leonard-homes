# Leonards Homes — website, member area and admin dashboard

Laravel 12 (PHP 8.2+) API + three React apps (website, member dashboard, admin), MySQL/MariaDB.
"View page source" shows only a short `<head>` with the page's SEO/Open Graph tags (filled from the
database, so WhatsApp/Facebook previews work) and `<div id="root">`.

Brand: Leonards blue **#1592e6** (buttons, footer) with white button text, royal **#2b30a6** accent,
white background, dark navy **#0c2d48** text. Everything is editable in **Admin › Appearance**.

---

## 1. Setup on XAMPP (Windows)

1. **PHP extensions**: in `C:\xampp\php\php.ini` these must be on (no `;` in front):
   `extension=gd`, `extension=zip`, `extension=intl`, `extension=fileinfo`, `extension=pdo_mysql`.
   (A backup of the original file is `php.ini.bak-before-leonards`.) **Restart Apache** afterwards
   from the XAMPP Control Panel: photo uploads need GD.
2. Install **Composer** (getcomposer.org) and **Node.js 20+**.
3. In `C:\xampp\htdocs\leonards`:
   ```
   composer install
   npm install
   npm run build
   php artisan migrate
   ```
   `migrate` keeps the existing `leonards_homes` tables and data and only **adds** the new tables
   and columns (it replaces "migration_002.sql"; the migrations are in `database/migrations/`).
   On an empty database it also creates the original tables with the starter content.
   A database backup taken before the upgrade is in `storage/app/backups/`.
4. Open `http://localhost/leonards/` (website), `/leonards/admin` (staff), `/leonards/account` (members).
   If no staff account exists yet, the admin login screen offers "Create the first admin".
5. `.env` holds the database login (`DB_*`), `APP_URL=http://localhost/leonards` and `ASSET_URL=/leonards`.

The old static site is kept for reference in `_legacy/` (not used).

### Clean URLs
No `.php` or `.html` in any address: `/about`, `/properties?type=sale`, `/property/12`, `/p/my-page`,
`/privacy`, `/cookies`, `/terms`, `/account/...`, `/admin/...`, API at `/api/...`.
`/leonards/.htaccess` forwards everything to `public/`, and `public/.htaccess` sends every route
(including `/p/slug`) to Laravel. Old links (`about.html`, `property.html?id=5`, `page.html?slug=x`) redirect (301).

### Live server
- Point the domain's document root at **`public/`**. Set in `.env`: `APP_URL=https://your-domain`,
  `ASSET_URL=` (empty), `APP_ENV=production`, `APP_DEBUG=false`, a strong `DB_PASSWORD`, and mail (`MAIL_*`)
  so password-reset emails are sent (on XAMPP they are written to `storage/logs/laravel.log`).
- Run `npm run build` after changing `ASSET_URL`, then `php artisan config:cache route:cache view:cache`.
- Use HTTPS: session cookies become `Secure` automatically, and the app adds `Strict-Transport-Security`.

**Go-live security checklist** (the XAMPP defaults are for this PC only)

Run **`php artisan lh:security-check`** on the live server after every deploy. It prints PASS / WARN / FAIL for
most items below and exits with code 1 if anything fails, so a deploy script can stop on it. It only reads; it changes nothing.

| Check | FAIL / WARN when |
|---|---|
| `APP_ENV`, `APP_DEBUG`, `LOG_LEVEL` | not `production` / debug on (FAIL) / level `debug` (WARN) |
| `APP_KEY` | empty or not a valid 32-byte key |
| Database | user is `root` or the password is empty (WARN if under 12 characters) |
| `APP_URL` | not `https://` |
| Turnstile | keys missing (WARN), or only one of the two set (FAIL) |
| `TRUSTED_PROXY_IPS` | the site answers through Cloudflare or another proxy (`CF-Ray`, `Via`…) and it is empty |
| Scheduler | hasn't run in 24 h (it writes `storage/app/schedule-heartbeat` every minute) |
| Backups | the newest `.sql` / `.gz` / `.zip` in `BACKUP_DIR` (default `storage/app/backups`) is over 24 h old |
| ffmpeg | not found (WARN) |
| `APP_URL/.env`, `APP_URL/storage/logs/laravel.log` | they don't answer 403/404 (FAIL if the file's content shows) |
| `public/uploads/.htaccess` | missing |
| `.exe` files | any in the project except `ffmpeg-9.1/bin/ffmpeg.exe` (`vendor/`, `node_modules/`, `.git/` not scanned; `ffprobe.exe` is a WARN) |
| `composer audit` | known security advisories (FAIL), abandoned packages (WARN) |

`--no-http` skips the requests to `APP_URL`, and `--no-audit` skips `composer audit` (it needs internet).
On XAMPP, the environment, database, scheduler and backup checks fail by design.

- [ ] `php artisan lh:security-check` shows no FAIL.
- [ ] `.env`: `APP_ENV=production`, `APP_DEBUG=false`, `LOG_LEVEL=warning`, and a fresh `APP_KEY` kept secret
      (it also encrypts the Paystack key saved in Settings).
- [ ] Database: a dedicated MySQL user with a strong password and rights on this database only. Never `root`
      with an empty password, and don't expose phpMyAdmin or port 3306 to the internet.
- [ ] Document root = `public/`. Check that `https://your-domain/.env` and `/storage/logs/laravel.log` do **not** open.
- [ ] HTTPS on, with HTTP redirected to HTTPS.
- [ ] Behind Cloudflare or another proxy, set `TRUSTED_PROXY_IPS`. Otherwise every visitor shares the proxy's IP
      and the rate limits hit everyone at once.
- [ ] Turn on the bot check: `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` (see section 7).
- [ ] Give the Super Admin and the hidden Developer accounts long, unique passwords. Remove staff who have left.
- [ ] Set up the scheduler (section 4) and automatic daily backups of the database and `public/uploads/`.
      Save the database dumps in `storage/app/backups/` (or set `BACKUP_DIR`) so the security check can see them.
      For example, a daily cron job: `mysqldump -u USER -p'PASS' leonards_homes | gzip > storage/app/backups/db-$(date +\%F).sql.gz`.
      Copy them off the server too.
- [ ] Run `composer audit` and `npm audit` now and then. Keep PHP and ffmpeg up to date.
- [ ] Keep no unknown `.exe` or other downloaded programs in the project folder.

## 2. Images (WebP) and videos (compressed)
- Every uploaded photo (properties, members, slides, team, pages, logo) is checked with `finfo`
  (JPG/PNG/WebP only, max 8 MB), re-encoded with GD to **WebP** (max 1600px, quality 75) plus a
  400px thumbnail, given a random name and stored in `public/uploads/`. `public/uploads/.htaccess`
  blocks script execution.
- Convert the old JPG images (still loaded from leonardshomes.com) to local WebP once:
  `php artisan lh:webp --dry-run` (list), then `php artisan lh:webp`.
- **Videos** (page-builder video block, property video tours) are compressed with **ffmpeg** to H.264 MP4
  (max 1280px wide, CRF 28, "faststart") with a WebP poster. The `ffmpeg-9.1` folder contains ffmpeg's
  *source code* only, which cannot run as is. Download a ready-made Windows build ("release essentials" from
  gyan.dev or a BtbN build), and copy its `bin\ffmpeg.exe` to **`ffmpeg-9.1\bin\ffmpeg.exe`**
  (or set `FFMPEG_PATH` in `.env`). Without ffmpeg, MP4/WebM videos up to 25 MB are accepted uncompressed,
  and the admin shows a warning. For large videos also raise `upload_max_filesize` and `post_max_size`
  (e.g. 200M) in php.ini.

## 3. Visitor location (looked up on your own server)
Run once: `php artisan lh:geoip --backfill`. It downloads the free **DB-IP City Lite** database (no account needed,
CC BY 4.0, attribution shown under Analytics › Top cities), tests it, installs it in `storage/app/geoip/` (outside the
web root) and fills in locations for earlier visits. The scheduler refreshes it on the 5th of each month.
Prefer MaxMind? Create a free account at maxmind.com, put the licence key in `.env` as `MAXMIND_LICENSE_KEY=...`
and run `php artisan lh:geoip`: GeoLite2-City is then used instead.
Without a database, locations are stored as "Unknown". Visitor IPs are never sent to third parties.
Only anonymised IPs are stored (e.g. `102.176.45.0`). Full-IP storage is a setting (off by default);
if switched on, full IPs are deleted after 30 days.
Behind Cloudflare/a proxy, list its IP ranges in `TRUSTED_PROXY_IPS` so `X-Forwarded-For` is trusted.

## 4. Daily clean-up job
`php artisan lh:cleanup` deletes real-time events (>24 h), full IPs (>30 days), raw analytics (>13 months,
after saving monthly totals), consent records (>24 months) and old reset tokens.
- **Linux cron**: `* * * * * cd /path/to/site && php artisan schedule:run >> /dev/null 2>&1`
- **Windows Task Scheduler**: a task that runs every day (or every minute) with
  Program `C:\xampp\php\php.exe`, Arguments `artisan schedule:run`, Start in `C:\xampp\htdocs\leonards`.
- **Fallback**: if no job is set up, the clean-up runs at most once a day when a staff member logs in.

## 5. Real-time (Server-Sent Events)
- Streams: `/api/admin/stream` (staff, filtered by role; agents only see their own leads/tours),
  `/api/account/stream` (a member's own listings, enquiries, tours), `/api/stream/public` (property status,
  menu/page/appearance changes, live visitor count). Each connection lasts ~55 s and the browser reconnects
  from `Last-Event-ID`; if SSE is blocked the apps poll every 30 s.
- **XAMPP**: works through Apache. Do **not** use `php artisan serve` for testing real-time (it handles
  one request at a time on Windows). `output_buffering` is switched off per stream request.
- **Live hosting**: keep `max_execution_time` ≥ 70 s (or 0) for PHP-FPM; for **Nginx** add
  `proxy_buffering off; gzip off;` for `/api/*stream*` (the app also sends `X-Accel-Buffering: no`).
  Cloudflare passes SSE through; don't enable "Rocket Loader"-style buffering on the stream URLs.
  Each open tab uses one PHP worker during its 55 s, so allow enough workers (e.g. `pm.max_children` ≥ 20).
- **Connection cap** (protects against someone opening hundreds of streams to take the site down): at most
  `SSE_PER_IP` open streams per IP (default 10) and `SSE_PUBLIC_MAX` for all website visitors together (default 40).
  Staff and members aren't counted in the visitor pool, so the admin stays live. Refused browsers get a 503
  and switch to polling every 30 s. Slots free themselves when a stream ends (at most about a minute).
  The public polling URL is limited to 30 requests per minute per IP.

## 6. Admin sections and roles
| Section | Super Admin | Manager | Agent | Marketing |
|---|---|---|---|---|
| Dashboard, Leads, Tour Bookings, Properties | ✓ | ✓ | own leads/tours, no delete | dashboard only |
| Listings for Review, Members | ✓ | ✓ | | |
| Homepage Slides, Developments | ✓ | ✓ | | ✓ |
| Services, Team, Values, How We Work | ✓ | | | ✓ |
| **Pages** (page builder), **Menus**, **Appearance**, Site Settings | ✓ | | | ✓ |
| Legal Pages, Analytics, Media Library | ✓ | ✓ | | ✓ |
| Users & Roles | ✓ | | | |
| Activity Log | ✓ | ✓ | | |

Roles are enforced in `app/Support/Perms.php` (server) and mirrored in `resources/js/admin/sections.js` (menu).

- **Menus**: drag-and-drop tree (mouse and touch), two levels, show/hide switches for whole menus, main items and
  submenu items (saved instantly), live desktop/mobile preview. Links to hidden pages disappear automatically.
- **Pages**: block page builder (hero/carousel, rich text, image + text, gallery, property grid, services,
  team, stats, FAQ, CTA, contact form, Book a Tour form, YouTube or uploaded video, map, spacer) with per-block
  background, alignment, spacing, animation, mobile/desktop visibility and anchor ID, plus a live preview.
  The Visible switch publishes/unpublishes a page (hidden pages return a styled 404). All rich text is sanitised on the server.
- **Appearance**: logo, favicon, colours (hex check + contrast warning), fonts, button/header style, glass blur,
  animations, footer text, WhatsApp button; served as CSS variables from `/api/appearance.css`. "Reset to brand defaults" included.
- **Legal Pages**: privacy, cookies, terms (starting text for Leonards Homes Limited, Ghana law, Act 843).
  **Draft: have a lawyer review before publishing.**

### Developer account (hidden)
`php artisan lh:developer someone@example.com` turns an existing staff account into the **Developer**:
full access plus **Developer › Access & Roles** (role permission matrix, personal access per user, role changes,
password resets, switching accounts off, moving open leads/tours between staff). The Developer is not shown to other
staff in Users & Roles, staff pickers or the activity log, and only the Developer can give that role.
`--remove` changes it back to Super Admin.

### Tour booking fee
**Settings** (Site Settings › Tour booking fee & payments, or the **Booking fee** button in Tour Bookings). Only a
Super Admin or Manager can change them; other staff see them read-only. The block has its own **Save booking fee** button.
- On/off switch, amount in GH₵ (GH₵ 0.10 to 10,000; default 1.00), a note shown to visitors, the **Pay now** and
  **Pay on arrival** options (each can be switched off, at least one stays on), and the Mobile Money number shown when
  Paystack is not connected.
- Every change goes to the Activity Log with old → new values (for example "Tour fee GH₵ 1.00 -> GH₵ 2.00"), who and when.
  Open websites pick up the new fee straight away.
- Each booking stores its **own** amount (`tour_bookings.fee_amount_pesewas`, `currency = GHS`) when it is made.
  Changing the fee later never changes an existing booking, and every Paystack checkout uses the stored amount.
  Any amount sent by the browser is ignored.

**Paystack keys** (Super Admin only: panel **Paystack online payments**)
- Paste the secret key (`sk_test_...` to try it, `sk_live_...` for real money) and, optionally, the webhook signing
  secret (`whsec_...`).
- The secret key is checked with Paystack (`GET /balance`), then stored encrypted with `APP_KEY`. It never appears in
  any page, API answer or log: only `sk_test_••••1234` and a **TEST** / **LIVE** badge are shown.
- `PAYSTACK_SECRET_KEY` and `PAYSTACK_WEBHOOK_SECRET` in `.env` work as a fallback.
- If `APP_KEY` changes, the panel says **Paste the key again**.
- Copy the webhook URL shown in the panel (`{APP_URL}/api/payments/paystack/webhook`) into Paystack › Settings ›
  API Keys & Webhooks. The old address `/api/paystack/webhook` still works.

**How a payment works**
1. **Book a Tour.** The form shows "Tour booking fee: GH₵ 1.00" with the two choices. Email becomes required when
   "Pay now" is chosen and Paystack is connected.
2. **Pay now.** The server opens a Paystack checkout (Mobile Money + card) for the booking's stored amount, using a
   reference like `LHT-15-a8F3k2LmQz`. Each attempt is saved in `tour_payments` (one booking can have several
   attempts, but only one can be `paid`; the database enforces this). The booking shows **Pending**.
3. **Confirmation.** The visitor comes back to `/tour/payment`, which calls `/api/tours/payment/verify`. The server
   asks Paystack (`GET /transaction/verify/{reference}`) and marks the payment **paid** only when status = success,
   amount = the stored amount and currency = GHS. Anything else is marked **failed** and gets "Try again" /
   "Pay on arrival instead". Values in the address bar are never trusted.
4. **Webhook.** The signed `charge.success` webhook runs the same check. The signature is checked with the `whsec_`
   secret (`Paystack-Signature`, at most 5 minutes old) or, if none is set, with the secret key (`X-Paystack-Signature`).
   An invalid signature gets 401.
5. **Counted once.** Marking a payment paid is locked in a database transaction, so a webhook and the return page
   arriving together count it, notify and email only once. A second successful payment for the same booking is kept
   as **duplicate** for a refund.
6. **Rate limits.** `/pay` and `/verify` are limited to 10 per minute per IP.
7. **Pay on arrival.** No Paystack call is made; the booking stays **Unpaid**.
8. **No key set.** "Pay now" shows the Mobile Money number and the booking reference, and staff mark the payment.

**What the customer sees**
- **Success screen:** "Payment received · GH₵ 1.00", the reference, date and time, Mobile Money or card, the tour
  and property, **Download receipt** (printable, with the logo and the scam-safety line) and **Confirm on WhatsApp**.
- **Notification and email:** a bell notification and an email "Payment received for your tour on …" with a receipt
  link. Guests also get the email; the link is signed and valid for 30 days.
- **My booked tours:** a badge on each tour (Paid with amount and date, Pending, Unpaid with a **Pay GH₵ 1.00**
  button, Failed, Refunded, Waived), a receipt link on paid tours, and live updates.

**What staff see** (Tour Bookings)
- **Table and filters:** a payment column (coloured badge + amount) and filter tabs Paid / Unpaid / Pending / Failed.
  The search box also finds payment references.
- **Payment history:** the **Payment** button and the eye view show every attempt (reference, channel, time, who
  recorded it).
- **Recording a payment:** staff can record **paid** (cash / MoMo received), **waived** or **refunded**, with a
  required note that goes to the Activity Log. Agents can only do this for their own tours. "Refunded" only records the
  status: send the money back in the Paystack dashboard.
- **Live and reports:** a live toast and sound when a payment is confirmed, a **Tour fees this month** card on the
  Dashboard, and **Payments CSV** (date range) in the Tour Bookings toolbar.
- **Code:** `app/Support/TourPayments.php` (rules), `app/Http/Controllers/PaymentController.php` (public endpoints),
  `Admin/TourController.php` (staff), `resources/js/admin/TourFee.jsx`.

**Test it (Paystack Test Mode)**
1. In Paystack, switch on **Test Mode** and copy the **test** secret key (`sk_test_...`). Paste it in Site Settings ›
   Paystack online payments: the badge shows **TEST**.
2. Set the fee to **GH₵ 1.00**, with Pay now and Pay on arrival on, and save.
3. Open Admin › Tour Bookings in another window.
4. On the website, Book a Tour with your email and choose **Pay now**.
   - Mobile Money: provider **MTN**, number `055 123 4987` (no PIN or OTP). Real numbers are declined in Test mode ("Please use the test mobile money number").
   - Card: test card `4084 0840 8408 4081`, any future expiry, CVV `408`, PIN `0000`, OTP `123456`.
5. Check the success screen ("Payment received · GH₵ 1.00", the reference and Download receipt).
6. Signed in as a member, **My booked tours** shows **Paid**.
7. In Admin › Tour Bookings, the row turns **Paid** live, with a toast and sound.
8. Try "Pay now" and close the Paystack window: the page offers Try again / Pay on arrival instead.
9. Webhooks need a public HTTPS address (Paystack cannot reach `localhost`). On XAMPP the return page confirms the
   payment; on the live server also test that the webhook arrives (Paystack › Settings › Webhooks shows each delivery).

**Automatic tests:** `php artisan test`. They run on a separate empty MySQL database, `leonards_homes_test`
(create it once: `CREATE DATABASE leonards_homes_test`). `phpunit.xml` points to it, and `tests/TestCase.php` refuses
any database whose name doesn't end in `_test`. Paystack is faked with `Http::fake()`, so no real calls are made.

### Listing videos (YouTube link + automatic photo video)
No video files are uploaded for listings. Owners (Post a property › Photos) and staff (Properties › Edit) can paste a
**YouTube link**; it plays on the property page only when the visitor presses play (youtube-nocookie).
Every listing with 2+ photos also gets a **photo video**: ffmpeg turns the photos into a 1280×720 MP4 with smooth
transitions and a gentle zoom (`app/Support/Slideshow.php`). It is made when staff approve a listing, with the
"Make video from photos" button (Properties › Edit, Listings for Review), and by `php artisan lh:slideshows`
(scheduled every 5 minutes, re-made only when photos change). Needs `ffmpeg-9.1\bin\ffmpeg.exe`.

### Property search
The header "Properties" item (menu style "Property search dropdown") opens a search panel: the inputs stay fixed and
only the results scroll; 6 results at a time with **Load more** and **Show all**. The Properties page works the same way
with a filter bar that stays under the header.

### Day / night mode
The admin and member dashboards have a theme button (sun / moon / monitor): Day, Night or Auto (follows the device).

### Notifications (Admin › Marketing › Notifications)
- Members have a **bell** (unread count, live) and a **Notifications** page (unread / all, type filter, search,
  mark as read, mark all as read). Automatic alerts are saved there too: listing approved / changes needed,
  interest in a listing, viewing requests, tour confirmations / changes and payments.
- Staff write messages with the rich-text editor and send them **now** or **at a scheduled time** to all members,
  property owners, buyers & tenants, chosen member types or hand-picked members. History shows delivered and
  read counts; the Delivery log lists every notification with its read status.
- Scheduled messages are sent by the scheduler every minute (`schedule:run`) and, as a fallback, on the next
  admin or member page load after the time.

### Promotions (Admin › Marketing › Promotions)
- Popup banner with an image slideshow, rich-text description, button, start / end dates, where it shows
  (website, member dashboard or both), how often (once, once a day, once per visit, every page), delay and priority.
- On/off switch per promotion; status Live / Scheduled / Expired / Off; views, clicks, click rate and a 30-day chart.
- The popup waits while another dialog (cookie banner, tour form) is open, closes with Esc or a click outside,
  and is remembered per browser so it isn't repeated. Editing a promotion shows it again.
- A ready-made owner promotion ("Own a property? Let us sell or rent it for you") is included, switched off.

### Property handlers (who deals with buyers and owners)
- Each property can have a **handler** (Admin › Properties › "Handled by"): the staff member who receives every
  enquiry and tour request for it (they are assigned automatically and get a live alert).
- Buyers' details go only to the handler / sales team. The **company contacts the owner**: staff see the owner's
  name, phone and email with Call / WhatsApp / Email buttons on member listings, and "Owner: name · phone" next to
  enquiries and tours for those properties. Owners only get anonymous updates ("Someone is interested…").
- **Agents** see an owner's phone and email only for properties they handle. Managers and admins see all of them,
  so an agent can't collect every owner's contacts.
- The owner is told who is handling the listing (first name only) and sees it on their listing cards.
- Without a handler, enquiries arrive unassigned as before.
- **Settings › Property handlers**: automatic assignment (the agent with the fewest properties, or a default handler).
  **Properties › Assign handlers** assigns many properties at once, and the "No handler" filter finds the gaps.

### Enquiries and the scam warning
- Every property card and property page has an **Enquire** button. It opens a popup with the enquiry form and the
  **company's** contacts (never the owner's).
- Enquiry, tour and owner forms have a confirm step ("We will call you on 0xx… from +233 30 254 4708").
  The safety notice (footer, property page, payment screens and member area) says Leonards Homes only calls from
  the official number and WhatsApp, and never asks for payment without calling from it first. The numbers come
  from Site Settings (phone 1 / WhatsApp).

### Member account type
Members can't change their own account type (owner / buyer / agent / developer). It's chosen at sign-up and changed
only by staff in Admin › Members. The profile page shows it read-only.

### Admin dialogs
The admin uses styled toasts and modals (`confirmDialog`, `alertDialog`, `promptDialog` in `resources/js/shared/ui.jsx`)
instead of the browser's `alert` / `confirm` / `prompt`.

### Admin tables: search, status buttons and View
- **Search:** each data table has its own search box in its header. This covers every Crud section (Leads, Tours,
  Properties, Members, Users, Slides, Developments, Services, Team, Values, How We Work), plus Pages, Notifications
  (messages and the Delivery log), Promotions, Activity Log, Access & Roles and the Analytics tables.
  - It searches every value in a row, not only the visible columns.
  - Several words must all match, for example `john viewing`.
  - It works together with the tabs. **Esc** or **×** clears it.
  - The shared pieces are `TableSearch` and `matchRow` in `resources/js/admin/ui.jsx`. There is no longer a search box in the top bar.
- **Status icon buttons (Leads and Tour Bookings):** one click sets the status. The current status is highlighted in its colour, and its name appears underneath. Hover an icon to see its name.

  | Leads | Tour Bookings |
  |---|---|
  | ✦ new · ☎ contacted · 📅 viewing · ✓ closed · ✕ lost | 🕒 requested · ✓ confirmed · ⚑ completed · ✕ cancelled · 👁 no show |

  **Lost**, **Cancelled** and **No show** ask for confirmation first, because a tour change can notify the customer.
  Agents see a plain label on leads and tours that belong to someone else.
- **View (eye icon)** on every row opens a read-only summary with tap-to-call and tap-to-email links, the message, owner details and the received date. Its **Edit** button opens the form.

### Owner campaign
- Page **/p/list-your-property** ("Sell or Let Your Property", editable in Pages) with an **Owner lead form**
  block: sell / rent out / manage / Airbnb, property type, location, bedrooms, expected price, best time to call.
- Requests arrive in Leads & Enquiries under the **Owners** tab with their details; the homepage has an owner band
  (Site Settings › Homepage: owner campaign) and the page is linked under Properties and in the footer.

### My booked tours (members) and rescheduling (staff)
- Anyone can still book a tour without an account. If the visitor is signed in to their member account, the form
  is pre-filled and the tour is linked to the account (`tour_bookings.booked_by`; `member_id` stays the listing owner).
- Tours booked on a device before logging in / registering are added to the account at login.
- Member area › **My booked tours**: upcoming and past tours, status, booking fee, "moved from" note,
  **Pay** (online, when Paystack is set up), **Change time** (WhatsApp) and **Cancel tour**. Updates arrive live.
- Admin › Tour Bookings: the calendar button on each row (or **Reschedule** in the week calendar) picks a new
  date and time with an optional reason. The old time is kept, the agent and the customer's account are notified,
  and a ready WhatsApp message for the customer is offered. Agents can only reschedule tours assigned to them.

## 7. Security summary
**Built in**
- **Database and requests:** Laravel query builder (prepared statements) everywhere; whitelisted tables and columns.
- **CSRF** on every write, except three endpoints:
  - the analytics beacon (whitelisted and rate-limited);
  - promotion counters (accepted only from this site's own pages);
  - the Paystack webhook (HMAC-signed).
- **Sessions:** a separate cookie per area (`lh_session` Lax, `lh_staff`/`lh_member` Strict, HttpOnly, Secure on HTTPS). The session is regenerated at login, and reset tokens are hashed and expire.
- **Login protection** (`App\Support\LoginGuard`, staff and members): three limits apply together.
  - 5 wrong passwords per email + IP in 15 minutes.
  - 20 per IP across all emails in an hour (stops password spraying).
  - 15 per account from any IP in an hour (stops an attack spread over many IPs).

  Wrong staff passwords are written to the activity log. When a staff account is locked, managers get a live security alert.
- **Sign-up:** doesn't reveal whether an email is registered. The real owner of that email is told by email instead.
- **Bot check (optional):** Cloudflare Turnstile on the enquiry, owner, tour and sign-up forms. Set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` in `.env` (free at dash.cloudflare.com › Turnstile). Without keys, the forms use the hidden honeypot field and rate limits.
- **Browser headers** (`App\Http\Middleware\SecurityHeaders`):
  - a Content-Security-Policy that allows scripts only from this site and Turnstile, frames only from Google Maps, YouTube and Turnstile, no plugins, and forms posting only to this site;
  - HSTS on HTTPS;
  - `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`.

  The CSP is skipped while `npm run dev` is running. If you add a new outside service (a chat widget, analytics, another map), add its domain to the CSP, or the browser will block it.
- **Counters:** property views and promotion counters count once per IP, whatever the browser, with an hourly cap per IP. A promotion click counts only after a view.
- **Live updates:** capped per IP and for all visitors together (section 5).
- **Uploads:** checked with finfo, size and pixel limits, re-encoded to WebP.
- **Content:** HTML is sanitised on the server.
- **Access:** permission checks on every admin endpoint and stream. Members only reach their own data. Agents see owners' contacts only for the properties they handle.
- **Other:** no secrets in front-end code; CORS closed.

**Still the site owner's job:** the go-live checklist in section 1. The most important items are `APP_DEBUG=false`, a real database password, HTTPS, Turnstile keys and backups.

## 8. How to test

**Two browsers side by side (real-time)**
1. Browser A: `/admin` as a manager. Browser B: the website.
   In B, send an enquiry and book a tour → A shows a toast and a sound, the sidebar badges go up, and the rows appear highlighted.
2. In A, mark a property **sold** → B (open on that property or the homepage) shows the "Sold" ribbon without refreshing.
3. In A, hide a submenu item in **Menus**, or change the colour in **Appearance** → B updates within a few seconds.
4. Browser B: `/account/register`, post a property with photos and submit it → A gets "New listing for review".
   Approve it in A → B (member dashboard) gets "Your listing is now live", and the property appears on the website.
5. Two staff editing the same lead/page → the other sees "Edited by NAME just now".

**Every feature on phone (390px), tablet (820px) and desktop (1366px)** (Chrome DevTools device toolbar)
- [ ] Header menu: dropdowns on hover/click/keyboard (Tab, Enter, Space, arrows, Esc); mobile slide-in with accordion; current page highlighted
- [ ] Homepage slider: swipe, arrows, dots, keyboard, pause button; featured properties and developments swipe on phones
- [ ] Property page: gallery and thumbnails, lightbox, map, video, WhatsApp share, copy link, similar properties, Book a Tour and Enquire
- [ ] Book a Tour: Sundays/past dates blocked, past time slots disabled today, success screen and WhatsApp confirm
- [ ] Member: register, login, forgot/reset password (link in `storage/logs/laravel.log` on XAMPP), 5-step form with a draft saved,
      drag-and-drop photos (max 12, 8 MB, JPG/PNG/WebP), reorder and cover, submit, edit, mark sold, delete, inbox, profile
- [ ] Admin review: preview, approve (with "feature on homepage"), request changes, reject with a reason
- [ ] Tours: list, week calendar, status changes, assign agent (an agent sees only their tours)
- [ ] Tour booking fee: the Paystack test steps in section 6 › Tour booking fee; Payment button (note required),
      Paid / Unpaid / Pending / Failed tabs, Payments CSV, Dashboard "Tour fees this month"
- [ ] `php artisan test`: all green (uses the `leonards_homes_test` database)
- [ ] Admin tables: type in each table's search box (several words, Esc clears); status icon buttons change the status
      (Lost / Cancelled / No show ask first); the eye icon opens the read-only view and its Edit button opens the form
- [ ] Cookie banner: Accept / Reject / Customise; "Cookie settings" in the footer reopens it; no `/api/track` requests before accepting
- [ ] Analytics: date ranges, comparison arrows, live visitors, countries/Ghana regions, funnel, campaigns, CSV export
- [ ] Pages: create, reorder blocks, preview on phone/tablet, publish/hide, duplicate, add to menu as a submenu item, `/p/slug`
- [ ] Legal pages show "Last updated"; footer links on every page
- [ ] Keyboard only: every control reachable, visible focus ring, Esc closes dialogs; reduced-motion setting turns animations off

**Security checks**
- [ ] `php artisan lh:security-check` on the live server: no FAIL
- [ ] Six wrong passwords in a row → "Too many sign-in attempts…" (staff and member logins)
- [ ] Sign up with an email that already has an account → neutral message, and the owner gets an email
- [ ] With Turnstile keys set: the "I am human" box shows on the enquiry, owner, tour and sign-up forms, and sending without it fails
- [ ] Browser DevTools › Console on the website, member area and admin: no "Content Security Policy" errors
      (maps, YouTube videos, fonts and photos load)
- [ ] As an agent: owners' phone numbers show only on properties assigned to you
