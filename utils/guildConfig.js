
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ==========================================
// RUTAS DE ALMACENAMIENTO
// ==========================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PROJECT_DIRECTORY = path.resolve(__dirname, '..');

const PROJECT_DATA_DIRECTORY = path.join(
    PROJECT_DIRECTORY,
    'data'
);

const PROJECT_CONFIG_FILE = path.join(
    PROJECT_DATA_DIRECTORY,
    'guild-config.json'
);

// Compatibilidad con la ubicación utilizada anteriormente.
const LEGACY_CONFIG_FILE = path.join(
    process.cwd(),
    'data',
    'guild-config.json'
);

// Si ya existe una configuración anterior, la conservamos.
const CONFIG_FILE =
    fs.existsSync(LEGACY_CONFIG_FILE)
        ? LEGACY_CONFIG_FILE
        : PROJECT_CONFIG_FILE;

const DATA_DIRECTORY = path.dirname(CONFIG_FILE);

// ==========================================
// PREPARAR ALMACENAMIENTO
// ==========================================

function ensureStorage() {
    if (!fs.existsSync(DATA_DIRECTORY)) {
        fs.mkdirSync(DATA_DIRECTORY, {
            recursive: true
        });
    }

    if (!fs.existsSync(CONFIG_FILE)) {
        fs.writeFileSync(
            CONFIG_FILE,
            '{}',
            'utf8'
        );
    }
}

// ==========================================
// LEER CONFIGURACIONES
// ==========================================

function readConfigs() {
    ensureStorage();

    try {
        const content = fs.readFileSync(
            CONFIG_FILE,
            'utf8'
        );

        const configs = JSON.parse(content);

        if (
            !configs ||
            typeof configs !== 'object' ||
            Array.isArray(configs)
        ) {
            throw new Error(
                'El archivo de configuración no contiene un objeto válido.'
            );
        }

        return configs;

    } catch (error) {
        throw new Error(
            `Error leyendo guild-config.json: ${error.message}`
        );
    }
}

// ==========================================
// GUARDAR CONFIGURACIONES
// ==========================================

function writeConfigs(configs) {
    ensureStorage();

    const temporaryFile = `${CONFIG_FILE}.tmp`;

    fs.writeFileSync(
        temporaryFile,
        JSON.stringify(configs, null, 4),
        'utf8'
    );

    fs.renameSync(
        temporaryFile,
        CONFIG_FILE
    );
}

// ==========================================
// OBTENER CONFIGURACIÓN DEL SERVIDOR
// ==========================================

export function getGuildConfig(guildId) {
    if (!guildId) {
        throw new Error(
            'Se necesita un ID de servidor para obtener la configuración.'
        );
    }

    const configs = readConfigs();

    return {
        welcomeChannelId: null,
        goodbyeChannelId: null,
        levelChannelId: null,
        modlogsChannelId: null,
        ...(configs[guildId] || {})
    };
}

// ==========================================
// CONFIGURAR CANALES DEL SERVIDOR
// ==========================================

export function setGuildChannel(guildId, key, channelId) {
    const allowedKeys = [
        'welcomeChannelId',
        'goodbyeChannelId',
        'levelChannelId',
        'modlogsChannelId'
    ];

    if (!guildId) {
        throw new Error(
            'Se necesita un ID de servidor.'
        );
    }

    if (!allowedKeys.includes(key)) {
        throw new Error(
            `Configuración no permitida: ${key}`
        );
    }

    if (
        channelId !== null &&
        typeof channelId !== 'string'
    ) {
        throw new Error(
            'El ID del canal debe ser un texto o null.'
        );
    }

    const configs = readConfigs();

    if (!configs[guildId]) {
        configs[guildId] = {};
    }

    configs[guildId][key] = channelId;

    writeConfigs(configs);

    return getGuildConfig(guildId);
}
