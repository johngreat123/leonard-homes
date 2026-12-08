<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * Safety net: RefreshDatabase wipes the database, so tests only ever run against a database whose
     * name ends in "_test" (phpunit.xml sets DB_DATABASE=leonards_homes_test), and never with a cached
     * config (php artisan config:cache would make phpunit.xml's settings ignored).
     */
    public function createApplication()
    {
        $app = parent::createApplication();
        if ($app->configurationIsCached()) {
            throw new \RuntimeException('Config is cached: run "php artisan config:clear" before running the tests.');
        }
        return $app;
    }

    protected function beforeRefreshingDatabase()
    {
        $db = (string) config('database.connections.' . config('database.default') . '.database');
        if (!str_ends_with($db, '_test')) {
            throw new \RuntimeException("Refusing to run tests on database \"$db\": its name must end in _test.");
        }
    }
}
