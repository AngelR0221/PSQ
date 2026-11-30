
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIRECTORY = path.join(process.cwd(), 'data');
const WORDS_FILE = path.join(DATA_DIRECTORY, 'palabras.json');

function ensureStorage() {
    if (!fs.existsSync(DATA_DIRECTORY)) {
        fs.mkdirSync(DATA_DIRECTORY, { recursive: true });
    }

    if (!fs.existsSync(WORDS_FILE)) {
        fs.writeFileSync(WORDS_FILE, '{}', 'utf8');
    }
}

function readData() {
    ensureStorage();

    try {
        return JSON.parse(fs.readFileSync(WORDS_FILE, 'utf8'));
    } catch (error) {
        throw new Error(`Error leyendo palabras.json: ${error.message}`);
    }
}

function writeData(data) {
    ensureStorage();

    fs.writeFileSync(
        WORDS_FILE,
        JSON.stringify(data, null, 4),
        'utf8'
    );
}

export function getWords(guildId) {
    const data = readData();
    return data[guildId] || [];
}

export function addWord(guildId, word, saidById, registeredById) {
    const data = readData();

    if (!data[guildId]) {
        data[guildId] = [];
    }

    const normalizedWord = word.trim().toLocaleLowerCase('es');

    const exists = data[guildId].some(
        entry =>
            entry.word.toLocaleLowerCase('es') === normalizedWord
    );

    if (exists) {
        return {
            success: false,
            reason: 'duplicate'
        };
    }

    const entry = {
        word: word.trim(),
        saidById,
        registeredById,
        createdAt: new Date().toISOString()
    };

    data[guildId].push(entry);
    writeData(data);

    return {
        success: true,
        entry,
        total: data[guildId].length
    };
}

// Permite deshacer el registro si falla la publicación.
export function removeWord(guildId, createdAt) {
    const data = readData();

    if (!data[guildId]) return false;

    const originalLength = data[guildId].length;

    data[guildId] = data[guildId].filter(
        entry => entry.createdAt !== createdAt
    );

    if (data[guildId].length === originalLength) {
        return false;
    }

    writeData(data);
    return true;
}
