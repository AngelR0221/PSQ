
import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const commandsPath = path.join(process.cwd(), 'commands');

async function loadCommands(directory) {
    const commands = [];

    if (!fs.existsSync(directory)) {
        return commands;
    }

    const files = fs.readdirSync(directory, {
        withFileTypes: true
    });

    for (const file of files) {
        const fullPath = path.join(directory, file.name);

        if (file.isDirectory()) {
            commands.push(...await loadCommands(fullPath));
        } else if (file.name.endsWith('.js')) {
            const module = await import(pathToFileURL(fullPath).href);
            commands.push(module.default);
        }
    }

    return commands;
}

async function deployCommands() {
    try {
        console.log('[PSQ] Iniciando registro de comandos...');

        if (!process.env.DISCORD_TOKEN ||
            !process.env.CLIENT_ID ||
            !process.env.GUILD_ID) {
            throw new Error('Faltan variables de configuración en .env');
        }

        const commands = await loadCommands(commandsPath);

        const commandData = commands.map(command => {
            if (!command?.data || !command?.execute) {
                throw new Error('Se encontró un comando inválido.');
            }

            return command.data.toJSON();
        });

        const rest = new REST({ version: '10' })
            .setToken(process.env.DISCORD_TOKEN);

        await rest.put(
            Routes.applicationGuildCommands(
                process.env.CLIENT_ID,
                process.env.GUILD_ID
            ),
            { body: commandData }
        );

        console.log(`[PSQ] ${commandData.length} comandos registrados correctamente.`);
    } catch (error) {
        console.error('[PSQ] Error:', error);
        process.exitCode = 1;
    }
}

deployCommands();
