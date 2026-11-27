
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const logDirectory = path.join(__dirname, 'logs');

if (!fs.existsSync(logDirectory)) {
    fs.mkdirSync(logDirectory, { recursive: true });
}

function getTimestamp() {
    return new Date().toLocaleTimeString('es-DO', {
        hour12: false
    });
}

function getLogFile() {
    const date = new Date().toISOString().split('T')[0];
    return path.join(logDirectory, `psq-${date}.log`);
}

function log(level, message) {
    const timestamp = getTimestamp();
    const formatted = `[${timestamp}] [${level}] ${message}`;

    console.log(formatted);

    fs.appendFileSync(
        getLogFile(),
        formatted + '\n',
        'utf8'
    );
}

export default {
    info: (message) => log('INFO', message),
    success: (message) => log('SUCCESS', message),
    warning: (message) => log('WARNING', message),
    error: (message) => log('ERROR', message),
    command: (message) => log('COMMAND', message),
    event: (message) => log('EVENT', message)
};
