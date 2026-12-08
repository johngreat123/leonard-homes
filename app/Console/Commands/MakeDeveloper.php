<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Give an existing staff account the hidden "developer" role (full access + Access & Roles),
 * or take it away again:   php artisan lh:developer someone@example.com [--remove]
 */
class MakeDeveloper extends Command
{
    protected $signature = 'lh:developer {email} {--remove : Change the account back to Super Admin}';
    protected $description = 'Make a staff account the hidden developer (or remove the role)';

    public function handle(): int
    {
        $email = strtolower(trim((string) $this->argument('email')));
        $u = DB::table('users')->where('email', $email)->first();
        if (!$u) {
            $this->error("No staff account uses $email. Create it in Admin > Users & Roles first.");
            return self::FAILURE;
        }
        $role = $this->option('remove') ? 'super_admin' : 'developer';
        DB::table('users')->where('id', $u->id)->update(['role' => $role, 'active' => 1, 'sections' => null]);
        $this->info("$u->name ($email) is now: " . str_replace('_', ' ', $role) . '. Log out and in again to see the change.');
        return self::SUCCESS;
    }
}
