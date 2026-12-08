<?php

use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// Determine if the application is in maintenance mode...
if (file_exists($maintenance = __DIR__.'/../storage/framework/maintenance.php')) {
    require $maintenance;
}

/*
 * Sub-folder support (XAMPP): /leonards/.htaccess forwards every request to /leonards/public/.
 * Tell Laravel the site's base is /leonards (not /leonards/public) so routes and URLs match.
 * On a live server where the domain points straight at /public this does nothing.
 */
$script = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
$uri    = $_SERVER['REQUEST_URI'] ?? '/';
$pubDir = rtrim(dirname($script), '/');
if ($pubDir !== '' && str_ends_with($pubDir, '/public') && !str_starts_with($uri, $pubDir . '/') && $uri !== $pubDir) {
    $base = substr($pubDir, 0, -strlen('/public'));
    $_SERVER['SCRIPT_NAME'] = $base . '/index.php';
    $_SERVER['PHP_SELF']    = $base . '/index.php';
}

// Register the Composer autoloader...
require __DIR__.'/../vendor/autoload.php';

// Bootstrap Laravel and handle the request...
/** @var Application $app */
$app = require_once __DIR__.'/../bootstrap/app.php';

$app->handleRequest(Request::capture());
