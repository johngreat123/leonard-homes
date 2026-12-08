<?php
/**
 * Leonards Homes API — shared setup
 * Edit the database details below for your XAMPP or live server.
 */
declare(strict_types=1);

const DB_HOST = 'localhost';
const DB_NAME = 'leonards_homes';
const DB_USER = 'root';
const DB_PASS = '';            // XAMPP default is empty; always set a strong password on the live server

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

session_set_cookie_params([
    'httponly' => true,
    'samesite' => 'Strict',
    'secure'   => !empty($_SERVER['HTTPS']),
]);
session_start();

function db(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $pdo = new PDO('mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    }
    return $pdo;
}

function out($data, int $code = 200): never {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(string $msg, int $code = 400): never { out(['error' => $msg], $code); }

function body(): array {
    $d = json_decode(file_get_contents('php://input') ?: '[]', true);
    return is_array($d) ? $d : [];
}

function settings(): array {
    $rows = db()->query('SELECT key_name, value FROM settings')->fetchAll();
    return array_column($rows, 'value', 'key_name');
}

function csrf_token(): string {
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}

function require_csrf(): void {
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!$sent || !hash_equals($_SESSION['csrf'] ?? '', $sent)) fail('Invalid security token. Please refresh and try again.', 403);
}

function current_user(): ?array {
    if (empty($_SESSION['uid'])) return null;
    // log out after 2 hours of inactivity
    if (time() - ($_SESSION['last'] ?? 0) > 7200) { session_destroy(); return null; }
    $_SESSION['last'] = time();
    $st = db()->prepare('SELECT id, name, email, role FROM users WHERE id = ? AND active = 1');
    $st->execute([$_SESSION['uid']]);
    return $st->fetch() ?: null;
}

set_exception_handler(function (Throwable $e) {
    error_log('[LH API] ' . $e->getMessage());
    fail('Server error. Please try again later.', 500);
});
