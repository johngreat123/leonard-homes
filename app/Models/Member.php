<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;

/** Public member account (owner / agent / developer) - separate from staff. */
class Member extends Authenticatable
{
    protected $table = 'members';
    public $timestamps = false;
    protected $fillable = ['name', 'phone', 'email', 'password_hash', 'type', 'verified', 'active', 'last_login_at'];
    protected $hidden = ['password_hash'];

    public function getAuthPasswordName(): string { return 'password_hash'; }
    public function getRememberTokenName(): string { return ''; }

    public function toPublic(): array
    {
        return ['id' => (int) $this->id, 'name' => $this->name, 'email' => $this->email, 'phone' => $this->phone,
                'type' => $this->type, 'verified' => (bool) $this->verified, 'created_at' => (string) $this->created_at];
    }
}
