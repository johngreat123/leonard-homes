<?php
/** Public website content: GET public.php?page=home|about */
require __DIR__ . '/bootstrap.php';

$page = $_GET['page'] ?? 'home';
$pdo  = db();
$data = ['settings' => settings()];

$data['developments'] = $pdo->query('SELECT id, name, category, image FROM developments WHERE active = 1 ORDER BY sort_order, id')->fetchAll();

if ($page === 'home') {
    $data['properties'] = $pdo->query(
        "SELECT id, title, type, location, price, beds, baths, furnishing, featured, image, description
         FROM properties WHERE status = 'available' ORDER BY featured DESC, created_at DESC LIMIT 24"
    )->fetchAll();
    $data['services'] = $pdo->query('SELECT id, title, description, icon FROM services WHERE active = 1 ORDER BY sort_order, id')->fetchAll();
} elseif ($page === 'about') {
    $data['team']    = $pdo->query('SELECT id, name, role, bio, photo FROM team WHERE active = 1 ORDER BY sort_order, id')->fetchAll();
    $data['values']  = $pdo->query('SELECT id, title, description FROM company_values ORDER BY sort_order, id')->fetchAll();
    $data['methods'] = $pdo->query('SELECT id, title, description, image FROM methods ORDER BY sort_order, id')->fetchAll();
} else {
    fail('Unknown page', 404);
}

header('Cache-Control: public, max-age=60');
out($data);
