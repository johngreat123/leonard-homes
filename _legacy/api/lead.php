<?php
/** Website enquiry form: POST lead.php  -> saves to `leads` */
require __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);
$in = body();

// Honeypot: bots fill the hidden "website" field
if (!empty($in['website'])) out(['ok' => true]);

// Simple rate limit: 5 enquiries per 10 minutes per session
$_SESSION['leads'] = array_filter($_SESSION['leads'] ?? [], fn($t) => $t > time() - 600);
if (count($_SESSION['leads']) >= 5) fail('Too many enquiries. Please call or WhatsApp us.', 429);

$name  = trim((string)($in['name'] ?? ''));
$phone = trim((string)($in['phone'] ?? ''));
$email = trim((string)($in['email'] ?? ''));
if ($name === '' || mb_strlen($name) > 120)              fail('Please enter your name.');
if (!preg_match('/^[0-9+\s()-]{7,30}$/', $phone))         fail('Please enter a valid phone number.');
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Please enter a valid email address.');

$allowed = ['Buying', 'Renting', 'Airbnb / Hostel', 'Land', 'Custom build', 'Property management', 'Listing my property'];
$interest = in_array($in['interest'] ?? '', $allowed, true) ? $in['interest'] : 'Buying';

$st = db()->prepare('INSERT INTO leads (name, phone, email, interest, property, message, source) VALUES (?, ?, ?, ?, ?, ?, ?)');
$st->execute([
    $name, $phone, $email ?: null, $interest,
    mb_substr(trim((string)($in['property'] ?? '')), 0, 200) ?: null,
    mb_substr(trim((string)($in['message'] ?? '')), 0, 2000) ?: null,
    'website',
]);
$_SESSION['leads'][] = time();
out(['ok' => true]);
