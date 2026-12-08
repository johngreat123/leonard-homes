<?php

namespace App\Support;

/**
 * Staff permissions.
 *  - developer:   hidden role, full access + "Access & Roles" (edit role permissions, per-user access, assign work).
 *                 Not listed in Users & Roles, staff pickers or the activity log for other staff.
 *  - super_admin: every section except Access & Roles.
 *  - other roles: the sections in ROLES, unless the developer changed them (settings key "role_permissions"),
 *                 or the user has a personal list (users.sections).
 * The admin front end receives the resolved list (user.sections) from /api/admin/me.
 */
class Perms
{
    /** Every admin section that can be granted. */
    public const SECTIONS = ['dashboard', 'analytics', 'leads', 'tours', 'properties', 'review', 'members', 'notifications', 'promotions', 'slides', 'pages', 'menus',
        'developments', 'services', 'team', 'values', 'methods', 'media', 'appearance', 'legal', 'users', 'settings', 'activity'];

    /** Default permissions per role. */
    public const ROLES = [
        'super_admin' => ['*'],
        'manager'     => ['dashboard', 'leads', 'tours', 'properties', 'review', 'members', 'notifications', 'promotions', 'slides', 'developments', 'analytics', 'legal', 'activity', 'media'],
        'agent'       => ['dashboard', 'leads', 'tours', 'properties'],
        'marketing'   => ['dashboard', 'notifications', 'promotions', 'slides', 'services', 'team', 'values', 'methods', 'developments', 'pages', 'legal', 'menus', 'appearance', 'analytics', 'settings', 'media'],
    ];
    /** Roles a developer can edit in the permission matrix. */
    public const EDITABLE_ROLES = ['manager', 'agent', 'marketing'];

    /** Current role permissions (defaults merged with the developer's changes). */
    public static function roles(): array
    {
        $saved = json_decode((string) Settings::get('role_permissions', ''), true);
        $out = self::ROLES;
        if (is_array($saved)) {
            foreach (self::EDITABLE_ROLES as $r) {
                if (isset($saved[$r]) && is_array($saved[$r])) $out[$r] = array_values(array_intersect(self::SECTIONS, $saved[$r]));
            }
        }
        return $out;
    }

    public static function sections(string $role): array
    {
        if ($role === 'developer') return ['*'];
        return self::roles()[$role] ?? [];
    }

    /** The sections this user can open (personal list wins over the role). */
    public static function sectionsFor($user): array
    {
        if (!$user) return [];
        if (in_array($user->role, ['developer', 'super_admin'], true)) return ['*'];
        $own = json_decode((string) ($user->sections ?? ''), true);
        if (is_array($own)) return array_values(array_intersect(self::SECTIONS, $own));
        return self::sections($user->role);
    }

    public static function can($user, string $section): bool
    {
        if (!$user) return false;
        if ($section === 'access') return self::isDeveloper($user);
        $p = self::sectionsFor($user);
        return in_array('*', $p, true) || in_array($section, $p, true);
    }

    public static function isAgent($user): bool
    {
        return $user && $user->role === 'agent';
    }

    public static function isDeveloper($user): bool
    {
        return $user && $user->role === 'developer';
    }
}
