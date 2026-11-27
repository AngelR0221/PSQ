
export const PSQ_ROLES = {
    GOD: '1575721416001585192',
    ADMIN: '1575721477251141673',
    MOD: '1575721554547970179'
};

export const PSQ_PERMISSIONS = {
    GOD: ['*'],

    ADMIN: [
        'moderation.warn',
        'moderation.kick',
        'moderation.ban',
        'moderation.unban',
        'moderation.timeout',
        'moderation.untimeout',
        'moderation.clear',
        'moderation.clearwarnings',
        'moderation.unwarn',
        'moderation.lock',
        'moderation.unlock',
        'moderation.logs',
        'roles.manage',
        'bot.configure'
    ],

    MOD: [
        'moderation.warn',
        'moderation.kick',
        'moderation.timeout',
        'moderation.clear',
        'moderation.lock',
        'moderation.unlock',
        'moderation.logs'
    ]
};

export function getMemberRank(member) {
    if (!member) return null;

    if (member.roles.cache.has(PSQ_ROLES.GOD)) {
        return 'GOD';
    }

    if (member.roles.cache.has(PSQ_ROLES.ADMIN)) {
        return 'ADMIN';
    }

    if (member.roles.cache.has(PSQ_ROLES.MOD)) {
        return 'MOD';
    }

    return null;
}

export function hasPermission(member, permission) {
    const rank = getMemberRank(member);

    if (!rank) return false;

    const permissions = PSQ_PERMISSIONS[rank];

    return permissions.includes('*') ||
        permissions.includes(permission);
}

export function canManageRank(actor, target) {
    const actorRank = getMemberRank(actor);
    const targetRank = getMemberRank(target);

    if (!actorRank) return false;

    const hierarchy = {
        GOD: 3,
        ADMIN: 2,
        MOD: 1
    };

    if (!targetRank) return true;

    return hierarchy[actorRank] > hierarchy[targetRank];
}
