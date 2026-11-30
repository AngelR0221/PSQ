
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIRECTORY = path.join(process.cwd(), 'data');
const XP_FILE = path.join(DATA_DIRECTORY, 'xp.json');

const TIME_ZONE = 'America/Santo_Domingo';

function xpRequired(level) {
    return 100 * (level ** 2);
}

function getCurrentWeekKey() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());

    const values = {};

    for (const part of parts) {
        values[part.type] = part.value;
    }

    const date = new Date(Date.UTC(
        Number(values.year),
        Number(values.month) - 1,
        Number(values.day)
    ));

    const weekday = date.getUTCDay();
    const daysSinceMonday = (weekday + 6) % 7;

    date.setUTCDate(date.getUTCDate() - daysSinceMonday);

    return [
        date.getUTCFullYear(),
        String(date.getUTCMonth() + 1).padStart(2, '0'),
        String(date.getUTCDate()).padStart(2, '0')
    ].join('-');
}

function ensureStorage() {
    if (!fs.existsSync(DATA_DIRECTORY)) {
        fs.mkdirSync(DATA_DIRECTORY, { recursive: true });
    }

    if (!fs.existsSync(XP_FILE)) {
        fs.writeFileSync(XP_FILE, '{}', 'utf8');
    }
}

function readData() {
    ensureStorage();

    try {
        return JSON.parse(fs.readFileSync(XP_FILE, 'utf8'));
    } catch (error) {
        throw new Error(`No se pudo leer xp.json: ${error.message}`);
    }
}

function writeData(data) {
    ensureStorage();

    fs.writeFileSync(
        XP_FILE,
        JSON.stringify(data, null, 4),
        'utf8'
    );
}

function calculateLevel(totalXp) {
    return Math.floor(Math.sqrt(totalXp / 100));
}

function prepareUser(data, guildId, userId) {
    if (!data[guildId]) {
        data[guildId] = {};
    }

    if (!data[guildId][userId]) {
        data[guildId][userId] = {
            xp: 0,
            weeklyXp: 0,
            weekStart: getCurrentWeekKey(),
            messages: 0,
            weeklyMessages: 0
        };
    }

    const user = data[guildId][userId];

    // Compatibilidad con los datos anteriores.
    user.xp ??= 0;
    user.messages ??= 0;
    user.weeklyMessages ??= 0;
    user.weeklyXp ??= 0;

    const currentWeek = getCurrentWeekKey();

    if (user.weekStart !== currentWeek) {
        user.weeklyXp = 0;
        user.weeklyMessages = 0;
        user.weekStart = currentWeek;
    }

    return user;
}

// ==========================================
// REGISTRAR MENSAJES
// ==========================================

export function recordMessage(guildId, userId) {
    const data = readData();
    const user = prepareUser(data, guildId, userId);

    user.messages += 1;
    user.weeklyMessages += 1;

    writeData(data);

    return {
        messages: user.messages,
        weeklyMessages: user.weeklyMessages
    };
}

// ==========================================
// CONSULTAR NIVEL
// ==========================================

export function getUserLevel(guildId, userId) {
    const data = readData();
    const user = data[guildId]?.[userId];

    const totalXp = user?.xp ?? 0;
    const level = calculateLevel(totalXp);

    const currentLevelXp = xpRequired(level);
    const nextLevelXp = xpRequired(level + 1);

    return {
        xp: totalXp,
        level,
        currentLevelXp,
        nextLevelXp,
        xpProgress: totalXp - currentLevelXp,
        xpNeeded: nextLevelXp - totalXp
    };
}

// ==========================================
// AÑADIR EXPERIENCIA
// ==========================================

export function addXp(guildId, userId, amount) {
    if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error('La cantidad de XP debe ser mayor que cero.');
    }

    const data = readData();
    const user = prepareUser(data, guildId, userId);

    const oldLevel = calculateLevel(user.xp);

    user.xp += amount;
    user.weeklyXp += amount;

    const newLevel = calculateLevel(user.xp);

    writeData(data);

    return {
        xp: user.xp,
        weeklyXp: user.weeklyXp,
        level: newLevel,
        oldLevel,
        leveledUp: newLevel > oldLevel,
        currentLevelXp: xpRequired(newLevel),
        nextLevelXp: xpRequired(newLevel + 1),
        xpProgress: user.xp - xpRequired(newLevel),
        xpNeeded: xpRequired(newLevel + 1) - user.xp
    };
}

// ==========================================
// ESTADÍSTICAS INDIVIDUALES
// ==========================================

export function getUserStats(guildId, userId) {
    const data = readData();
    const user = data[guildId]?.[userId];

    const stats = user || {};
    const currentWeek = getCurrentWeekKey();

    const totalXp = stats.xp ?? 0;
    const level = calculateLevel(totalXp);

    const weeklyDataIsCurrent = stats.weekStart === currentWeek;

    const currentLevelXp = xpRequired(level);
    const nextLevelXp = xpRequired(level + 1);

    return {
        xp: totalXp,
        level,
        messages: stats.messages ?? 0,
        weeklyMessages: weeklyDataIsCurrent
            ? stats.weeklyMessages ?? 0
            : 0,
        weeklyXp: weeklyDataIsCurrent
            ? stats.weeklyXp ?? 0
            : 0,
        currentLevelXp,
        nextLevelXp,
        xpProgress: totalXp - currentLevelXp,
        xpNeeded: nextLevelXp - totalXp
    };
}

// ==========================================
// RANKING GENERAL
// ==========================================

export function getLeaderboard(guildId, limit = 10) {
    const data = readData();
    const guildUsers = data[guildId] || {};

    return Object.entries(guildUsers)
        .map(([userId, user]) => ({
            userId,
            xp: user.xp ?? 0,
            level: calculateLevel(user.xp ?? 0)
        }))
        .sort((a, b) => b.xp - a.xp)
        .slice(0, limit);
}

// ==========================================
// RANKING SEMANAL DE XP
// ==========================================

export function getWeeklyLeaderboard(guildId, limit = 10) {
    const data = readData();
    const guildUsers = data[guildId] || {};
    const currentWeek = getCurrentWeekKey();

    return Object.entries(guildUsers)
        .map(([userId, user]) => ({
            userId,
            weeklyXp: user.weekStart === currentWeek
                ? user.weeklyXp ?? 0
                : 0,
            totalXp: user.xp ?? 0,
            level: calculateLevel(user.xp ?? 0)
        }))
        .filter(user => user.weeklyXp > 0)
        .sort((a, b) => b.weeklyXp - a.weeklyXp)
        .slice(0, limit);
}

// ==========================================
// RANKING SEMANAL DE MENSAJES
// ==========================================

export function getActivityLeaderboard(guildId, limit = 10) {
    const data = readData();
    const guildUsers = data[guildId] || {};
    const currentWeek = getCurrentWeekKey();

    return Object.entries(guildUsers)
        .map(([userId, user]) => ({
            userId,
            weeklyMessages: user.weekStart === currentWeek
                ? user.weeklyMessages ?? 0
                : 0,
            messages: user.messages ?? 0,
            xp: user.xp ?? 0,
            level: calculateLevel(user.xp ?? 0)
        }))
        .filter(user => user.weeklyMessages > 0)
        .sort((a, b) => b.weeklyMessages - a.weeklyMessages)
        .slice(0, limit);
}
