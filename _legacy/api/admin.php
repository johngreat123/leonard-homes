<?php
/**
 * Admin dashboard API (login required, role-based permissions)
 *   GET  admin.php?entity=properties          -> list rows
 *   POST admin.php?entity=properties          -> {"action":"save","data":{...}} or {"action":"delete","id":5}
 *   GET  admin.php?entity=stats               -> dashboard numbers
 */
require __DIR__ . '/bootstrap.php';

$user = current_user();
if (!$user) fail('Please log in.', 401);

/* Which tables and columns the dashboard may touch (whitelist) */
$ENTITIES = [
    'properties'   => ['table' => 'properties',     'cols' => ['title', 'type', 'location', 'price', 'beds', 'baths', 'furnishing', 'status', 'featured', 'image', 'description']],
    'leads'        => ['table' => 'leads',          'cols' => ['name', 'phone', 'email', 'interest', 'property', 'message', 'status', 'assigned_to']],
    'developments' => ['table' => 'developments',   'cols' => ['name', 'category', 'image', 'sort_order', 'active']],
    'services'     => ['table' => 'services',       'cols' => ['title', 'description', 'icon', 'sort_order', 'active']],
    'team'         => ['table' => 'team',           'cols' => ['name', 'role', 'bio', 'photo', 'sort_order', 'active']],
    'values'       => ['table' => 'company_values', 'cols' => ['title', 'description', 'sort_order']],
    'methods'      => ['table' => 'methods',        'cols' => ['title', 'description', 'image', 'sort_order']],
    'users'        => ['table' => 'users',          'cols' => ['name', 'email', 'role', 'active']],
];

/* Role permissions: which entities each role can view / edit */
$PERMS = [
    'super_admin' => ['*'],
    'manager'     => ['properties', 'leads', 'developments', 'stats', 'activity'],
    'agent'       => ['properties', 'leads', 'stats'],
    'marketing'   => ['services', 'team', 'values', 'methods', 'developments', 'settings', 'stats'],
];
function can(array $user, string $entity, array $perms): bool {
    $p = $perms[$user['role']] ?? [];
    return in_array('*', $p, true) || in_array($entity, $p, true);
}

$entity = $_GET['entity'] ?? '';
if (!can($user, $entity, $PERMS)) fail('You do not have permission for this section.', 403);
$pdo = db();

function log_action(int $uid, string $action, string $entity, ?int $id = null): void {
    db()->prepare('INSERT INTO activity_log (user_id, action, entity, entity_id) VALUES (?, ?, ?, ?)')->execute([$uid, $action, $entity, $id]);
}

/* ---------- Read ---------- */
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if ($entity === 'stats') {
        $q = fn($sql) => (int)$pdo->query($sql)->fetchColumn();
        out([
            'properties'   => $q("SELECT COUNT(*) FROM properties WHERE status = 'available'"),
            'leads_new'    => $q("SELECT COUNT(*) FROM leads WHERE status = 'new'"),
            'leads_week'   => $q("SELECT COUNT(*) FROM leads WHERE created_at >= NOW() - INTERVAL 7 DAY"),
            'leads_total'  => $q('SELECT COUNT(*) FROM leads'),
            'closed'       => $q("SELECT COUNT(*) FROM leads WHERE status = 'closed'"),
            'developments' => $q('SELECT COUNT(*) FROM developments'),
            'by_month'     => $pdo->query("SELECT DATE_FORMAT(created_at, '%b') AS m, COUNT(*) AS n FROM leads
                                           WHERE created_at >= DATE_SUB(DATE_FORMAT(NOW(), '%Y-%m-01'), INTERVAL 5 MONTH)
                                           GROUP BY YEAR(created_at), MONTH(created_at), m ORDER BY YEAR(created_at), MONTH(created_at)")->fetchAll(),
            'by_interest'  => $pdo->query('SELECT interest AS label, COUNT(*) AS n FROM leads GROUP BY interest ORDER BY n DESC')->fetchAll(),
        ]);
    }
    if ($entity === 'settings') out(['rows' => settings()]);
    if ($entity === 'activity') {
        out(['rows' => $pdo->query('SELECT a.action, a.entity, a.entity_id, a.created_at, u.name FROM activity_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 50')->fetchAll()]);
    }
    $e = $ENTITIES[$entity] ?? fail('Unknown section', 404);
    $cols = implode(', ', array_merge(['id'], $e['cols'], $entity === 'leads' || $entity === 'properties' ? ['created_at'] : []));
    $where = '';
    // agents only see leads assigned to them (or not yet assigned)
    if ($entity === 'leads' && $user['role'] === 'agent') $where = 'WHERE assigned_to IS NULL OR assigned_to = ' . (int)$user['id'];
    out(['rows' => $pdo->query("SELECT $cols FROM {$e['table']} $where ORDER BY id DESC")->fetchAll()]);
}

/* ---------- Write ---------- */
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405);
require_csrf();
$in = body();

if ($entity === 'settings') {
    $st = $pdo->prepare('INSERT INTO settings (key_name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)');
    foreach (($in['data'] ?? []) as $k => $v) {
        if (preg_match('/^[a-z0-9_]{1,50}$/', (string)$k)) $st->execute([$k, mb_substr((string)$v, 0, 5000)]);
    }
    log_action((int)$user['id'], 'update', 'settings');
    out(['ok' => true]);
}

$e = $ENTITIES[$entity] ?? fail('Unknown section', 404);

if (($in['action'] ?? '') === 'delete') {
    if ($user['role'] === 'agent') fail('Agents cannot delete records.', 403);
    $id = (int)($in['id'] ?? 0);
    $pdo->prepare("DELETE FROM {$e['table']} WHERE id = ?")->execute([$id]);
    log_action((int)$user['id'], 'delete', $entity, $id);
    out(['ok' => true]);
}

if (($in['action'] ?? '') === 'save') {
    $data = array_intersect_key($in['data'] ?? [], array_flip($e['cols']));
    $data = array_map(fn($v) => is_string($v) ? trim($v) : $v, $data);
    if (!$data) fail('Nothing to save.');
    $id = (int)($in['data']['id'] ?? 0);

    if ($id) {
        $set = implode(', ', array_map(fn($c) => "`$c` = ?", array_keys($data)));
        $pdo->prepare("UPDATE {$e['table']} SET $set WHERE id = ?")->execute([...array_values($data), $id]);
        log_action((int)$user['id'], 'update', $entity, $id);
    } else {
        if ($entity === 'users') {
            // new users get a temporary password that they change after first login
            $temp = bin2hex(random_bytes(5));
            $data['password_hash'] = password_hash($temp, PASSWORD_DEFAULT);
        }
        $cols = implode(', ', array_map(fn($c) => "`$c`", array_keys($data)));
        $ph   = implode(', ', array_fill(0, count($data), '?'));
        $pdo->prepare("INSERT INTO {$e['table']} ($cols) VALUES ($ph)")->execute(array_values($data));
        $id = (int)$pdo->lastInsertId();
        log_action((int)$user['id'], 'create', $entity, $id);
        if (isset($temp)) out(['ok' => true, 'id' => $id, 'temp_password' => $temp]);
    }
    out(['ok' => true, 'id' => $id]);
}

fail('Unknown action');
