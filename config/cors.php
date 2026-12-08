<?php

/*
 * The website, member area and admin all call the API from the same origin,
 * so no cross-origin access is needed. Keeping this list empty means other
 * websites cannot read the API from a visitor's browser.
 */
return [
    'paths' => [],
    'allowed_methods' => ['GET', 'POST', 'PUT', 'DELETE'],
    'allowed_origins' => [],
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
