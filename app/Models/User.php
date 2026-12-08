<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;

/** Staff account (admin dashboard). Uses the existing `users` table. */
class User extends Authenticatable
{
    protected $table = 'users';
    public $timestamps = false;
    protected $fillable = ['name', 'email', 'role', 'sections', 'password_hash', 'active'];
    protected $hidden = ['password_hash'];

    public function getAuthPasswordName(): string { return 'password_hash'; }
    public function getRememberTokenName(): string { return ''; }

    public function toPublic(): array
    {
        return ['id' => (int) $this->id, 'name' => $this->name, 'email' => $this->email, 'role' => $this->role];
    }
}
