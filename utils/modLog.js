
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDirectory = path.resolve(__dirname, '../data');
const modLogsFile = path.join(dataDirectory, 'modlogs.json');

export function recordModLog({
    guildId,
    action,
    user,
    moderator,
    reason,
    duration = null
}) {
    if (!fs.existsSync(dataDirectory)) {
        fs.mkdirSync(dataDirectory, { recursive: true });
    }

    let logs = {};

    if (fs.existsSync(modLogsFile)) {
        const content = fs.readFileSync(modLogsFile, 'utf8');
        logs = JSON.parse(content || '{}');
    }

    if (!logs[guildId]) {
        logs[guildId] = [];
    }

    const record = {
        id: Date.now().toString(),
        action,
        userId: user.id,
        userTag: user.tag,
        moderatorId: moderator.id,
        moderatorTag: moderator.tag,
        reason,
        duration,
        timestamp: new Date().toISOString()
    };

    logs[guildId].push(record);

    fs.writeFileSync(
        modLogsFile,
        JSON.stringify(logs, null, 4),
        'utf8'
    );

    return record;
}
