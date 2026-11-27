
import 'dotenv/config';

import {
    Client,
    GatewayIntentBits,
    Collection
} from 'discord.js';

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import logger from './logger.js';

import {
    getMemberRank,
    hasPermission
} from './utils/permissions.js';

logger.info('Iniciando PSQ...');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

client.commands = new Collection();

// ==========================================
// PERMISOS DE LOS COMANDOS
// ==========================================

const commandPermissions = {
    warn: 'moderation.warn',
    kick: 'moderation.kick',
    ban: 'moderation.ban',
    unban: 'moderation.unban',
    timeout: 'moderation.timeout',
    untimeout: 'moderation.untimeout',
    clear: 'moderation.clear',
    clearwarnings: 'moderation.clearwarnings',
    unwarn: 'moderation.unwarn',
    warnings: 'moderation.logs',
    modlogs: 'moderation.logs',
    lock: 'moderation.lock',
    unlock: 'moderation.unlock'
};

// ==========================================
// CARGAR COMANDOS
// ==========================================

async function loadCommands(directory) {
    if (!fs.existsSync(directory)) {
        logger.warning(`Carpeta no encontrada: ${directory}`);
        return;
    }

    const files = fs.readdirSync(directory, {
        withFileTypes: true
    });

    for (const file of files) {
        const fullPath = path.join(directory, file.name);

        if (file.isDirectory()) {
            await loadCommands(fullPath);

        } else if (file.name.endsWith('.js')) {
            try {
                const commandModule = await import(
                    pathToFileURL(fullPath).href
                );

                const command = commandModule.default;

                if (command?.data && command?.execute) {
                    client.commands.set(command.data.name, command);

                    logger.success(
                        `Comando cargado: /${command.data.name}`
                    );
                } else {
                    logger.warning(`Comando inválido: ${file.name}`);
                }

            } catch (error) {
                logger.error(
                    `Error cargando ${file.name}: ${error.stack || error.message}`
                );
            }
        }
    }
}

const commandsDirectory = path.join(process.cwd(), 'commands');

await loadCommands(commandsDirectory);

// ==========================================
// EVENTOS PRINCIPALES
// ==========================================

client.once('clientReady', () => {
    logger.success(`PSQ conectado como ${client.user.tag}`);
    logger.info(`Servidores conectados: ${client.guilds.cache.size}`);
    logger.info(`Comandos disponibles: ${client.commands.size}`);
});

// ==========================================
// INTERACCIONES Y SEGURIDAD
// ==========================================

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    logger.info(
        `Interacción recibida: /${interaction.commandName}`
    );

    const command = client.commands.get(interaction.commandName);

    if (!command) {
        logger.error(
            `No se encontró el comando: /${interaction.commandName}`
        );

        return interaction.reply({
            content: '❌ Este comando no está disponible.',
            ephemeral: true
        });
    }

    try {
        if (!interaction.inGuild()) {
            return interaction.reply({
                content: '❌ Este comando solo puede utilizarse dentro de un servidor.',
                ephemeral: true
            });
        }

        // Obtener el miembro que ejecuta el comando.
        const member = await interaction.guild.members.fetch(
            interaction.user.id
        );

        // Identificar el rango de PSQ.
        const rank = getMemberRank(member);

        if (!rank) {
            logger.warning(
                `${interaction.user.tag} intentó utilizar /${interaction.commandName} sin rango PSQ.`
            );

            return interaction.reply({
                content: '⛔ No tienes un rango autorizado para utilizar PSQ.',
                ephemeral: true
            });
        }

        // Obtener el permiso requerido por el comando.
        const requiredPermission =
            commandPermissions[interaction.commandName];

        // Los comandos sin permiso configurado quedan bloqueados.
        if (!requiredPermission) {
            logger.warning(
                `El comando /${interaction.commandName} no tiene permisos configurados.`
            );

            return interaction.reply({
                content: '⛔ Este comando todavía no tiene permisos configurados en PSQ.',
                ephemeral: true
            });
        }

        // Comprobar el permiso del rango.
        if (!hasPermission(member, requiredPermission)) {
            logger.warning(
                `${interaction.user.tag} (${rank}) intentó utilizar /${interaction.commandName} sin autorización.`
            );

            return interaction.reply({
                content: '⛔ Tu rango de PSQ no tiene permiso para utilizar este comando.',
                ephemeral: true
            });
        }

        logger.info(
            `${interaction.user.tag} ejecutó /${interaction.commandName} | Rango: ${rank} | Permiso: ${requiredPermission}`
        );

        // Ejecutar el comando autorizado.
        await command.execute(interaction, logger);

    } catch (error) {
        logger.error(
            `Error ejecutando /${interaction.commandName}: ${error.stack || error.message}`
        );

        const response = {
            content: '❌ Ha ocurrido un error al ejecutar este comando.',
            ephemeral: true
        };

        if (interaction.replied || interaction.deferred) {
            await interaction.followUp(response).catch(() => {});
        } else {
            await interaction.reply(response).catch(() => {});
        }
    }
});

// ==========================================
// EVENTOS DEL SERVIDOR
// ==========================================

client.on('guildCreate', guild => {
    logger.event(
        `PSQ añadido a: ${guild.name} (${guild.id})`
    );
});

client.on('guildDelete', guild => {
    logger.warning(
        `PSQ salió de: ${guild.name} (${guild.id})`
    );
});

client.on('guildMemberAdd', member => {
    logger.event(
        `${member.user.tag} entró a ${member.guild.name}`
    );
});

client.on('guildMemberRemove', member => {
    logger.event(
        `${member.user.tag} salió de ${member.guild.name}`
    );
});

// ==========================================
// ERRORES
// ==========================================

client.on('error', error => {
    logger.error(error.stack || error.message);
});

process.on('unhandledRejection', reason => {
    logger.error(
        `Promesa rechazada: ${reason?.stack || reason}`
    );
});

// ==========================================
// CONEXIÓN CON DISCORD
// ==========================================

client.login(process.env.DISCORD_TOKEN).catch(error => {
    logger.error(
        `Error de conexión: ${error.message}`
    );
});
