# Leonards Homes website (concept)

A modern website with an admin dashboard, built in the Leonards Homes logo colours
(royal blue, sky blue and white). All content loads from MySQL through a small PHP API.

## Files
- `index.html` – home page
- `about.html` – About Us page
- `admin/` – admin dashboard (login, leads, properties, content, users and roles, settings, activity log)
- `assets/` – styles and scripts
- `api/` – PHP API (PDO, prepared statements, sessions, CSRF tokens, role permissions)
- `database/schema.sql` – tables and starter content

## Run it on XAMPP
1. Copy this folder to `C:\xampp\htdocs\leonards` and start Apache and MySQL.
2. Open phpMyAdmin → Import → choose `database/schema.sql`.
3. Check the database login in `api/bootstrap.php` (XAMPP default: root with no password).
4. Open `http://localhost/leonards/admin/` and create the first Super Admin account.
5. **Delete `api/setup.php`** after creating that account.
6. Open `http://localhost/leonards/` to see the website.

Opening the HTML files directly (without XAMPP) shows the same design with built-in demo data.

## Roles
| Role | Can manage |
|---|---|
| Super Admin | Everything, including users and settings |
| Manager | Properties, leads, developments, activity log |
| Agent | Properties and their own leads (cannot delete) |
| Marketing | Services, team, values, How We Work, developments, site settings |

## Before going live
- Set a strong MySQL password and use HTTPS.
- Replace the four "(sample)" listings and confirm the Leonards Values with management.
- Confirm the WhatsApp number in Site Settings.
- Images currently load from leonardshomes.com. For production, upload them to your own server
  (e.g. converted to WebP) and update the image URLs in the dashboard.
