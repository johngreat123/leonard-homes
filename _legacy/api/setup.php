<?php
/**
 * ONE-TIME SETUP: creates the first Super Admin account.
 * Works only while the users table is empty. Delete this file after use.
 *   POST setup.php  {"name":"...","email":"...","password":"..."}
 * (The admin dashboard shows a "Create first admin" form that calls this.)
 */
require __DIR__ . '/bootstrap.php';

$count = (int)db()->query('SELECT COUNT(*) FROM users')->fetchColumn();
if ($_SERVER['REQUEST_METHOD'] === 'GET') out(['needs_setup' => $count === 0]);
if ($count > 0) fail('Setup is already done. Delete api/setup.php.', 403);

$in = body();
$name  = trim((string)($in['name'] ?? ''));
$email = strtolower(trim((string)($in['email'] ?? '')));
$pass  = (string)($in['password'] ?? '');
if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Enter a name and a valid email.');
if (strlen($pass) < 10) fail('Use a password of at least 10 characters.');

db()->prepare("INSERT INTO users (name, email, role, password_hash, active) VALUES (?, ?, 'super_admin', ?, 1)")
    ->execute([$name, $email, password_hash($pass, PASSWORD_DEFAULT)]);
out(['ok' => true]);
