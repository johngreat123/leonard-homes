<?php
/** Admin login: auth.php?action=me|login|logout */
require __DIR__ . '/bootstrap.php';

$action = $_GET['action'] ?? 'me';

if ($action === 'me') {
    $u = current_user();
    if (!$u) out(['user' => null], 401);
    out(['user' => $u, 'csrf' => csrf_token()]);
}

if ($action === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    // slow down brute force: max 5 failed attempts per 15 minutes per session
    $_SESSION['fails'] = array_filter($_SESSION['fails'] ?? [], fn($t) => $t > time() - 900);
    if (count($_SESSION['fails']) >= 5) fail('Too many attempts. Try again in 15 minutes.', 429);

    $in = body();
    $st = db()->prepare('SELECT id, name, email, role, password_hash FROM users WHERE email = ? AND active = 1');
    $st->execute([strtolower(trim((string)($in['email'] ?? '')))]);
    $u = $st->fetch();
    if (!$u || !password_verify((string)($in['password'] ?? ''), $u['password_hash'])) {
        $_SESSION['fails'][] = time();
        fail('Wrong email or password.', 401);
    }
    session_regenerate_id(true);
    $_SESSION['uid'] = $u['id'];
    $_SESSION['last'] = time();
    unset($_SESSION['fails'], $u['password_hash']);
    db()->prepare('INSERT INTO activity_log (user_id, action, entity, entity_id) VALUES (?, ?, ?, ?)')->execute([$u['id'], 'login', 'users', $u['id']]);
    out(['user' => $u, 'csrf' => csrf_token()]);
}

if ($action === 'logout' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf();
    $_SESSION = [];
    session_destroy();
    out(['ok' => true]);
}

fail('Unknown action', 404);
