
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIRECTORY = path.join(process.cwd(), 'data');
const CONFIG_FILE = path.join(DATA_DIRECTORY, 'guild-config.json');

function ensureStorage() {
    if (!fs.existsSync(DATA_DIRECTORY)) {
        fs.mkdirSync(DATA_DIRECTORY, { recursive: true });
    }

    if (!fs.existsSync(CONFIG_FILE)) {
        fs.writeFileSync(CONFIG_FILE, '{}', 'utf8');
    }
}

function readConfigs() {
    ensureStorage();

    const content = fs.readFileSync(CONFIG_FILE, 'utf8');
    return JSON.parse(content);
}

function writeConfigs(configs) {
    ensureStorage();

    fs.writeFileSync(
        CONFIG_FILE,
        JSON.stringify(configs, null, 4),
        'utf8'
    );
}

export function getGuildConfig(guildId) {
    const configs = readConfigs();

    return {
        welcomeChannelId: null,
        goodbyeChannelId: null,
        levelChannelId: null,
        modlogsChannelId: null,
        ...(configs[guildId] || {})
    };
}

export function setGuildChannel(guildId, key, channelId) {
    const allowedKeys = [
        'welcomeChannelId',
        'goodbyeChannelId',
        'levelChannelId',
        'modlogsChannelId'
    ];

    if (!allowedKeys.includes(key)) {
        throw new Error(`Configuración no permitida: ${key}`);
    }

    const configs = readConfigs();

    if (!configs[guildId]) {
        configs[guildId] = {};
    }

    configs[guildId][key] = channelId;

    writeConfigs(configs);

    return configs[guildId];
}
