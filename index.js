
import 'dotenv/config';

import {
    Client,
    GatewayIntentBits,
    Collection
} from 'discord.js';

import fs from 'node:fs';
import path from 'node:path';
import {
    fileURLToPath,
    pathToFileURL
} from 'node:url';

import { randomInt } from 'node:crypto';

import logger from './logger.js';

import {
    getMemberRank,
    hasPermission
} from './utils/permissions.js';

import { getGuildConfig } from './utils/guildConfig.js';

import {
    addXp,
    recordMessage
} from './utils/levelSystem.js';

import {
    handleMusicButton
} from './utils/music/musicControls.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

logger.info('Iniciando PSQ...');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildVoiceStates
    ]
});

client.commands = new Collection();

const XP_COOLDOWN = 60 * 1000;
const xpCooldowns = new Map();

const commandPermissions = {
    warn: 'moderation.warn',
    kick: 'moderation.kick',
    ban: 'moderation.ban',
    unban: 'moderation.ban',
    timeout: 'moderation.timeout',
    untimeout: 'moderation.untimeout',
    clear: 'moderation.clear',
    clearwarnings: 'moderation.clearwarnings',
    unwarn: 'moderation.unwarn',
    warnings: 'moderation.logs',
    modlogs: 'moderation.logs',
    lock: 'moderation.lock',
    unlock: 'moderation.lock',
    config: 'bot.configure'
};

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
            continue;
        }

        if (!file.name.endsWith('.js')) continue;

        try {
            const commandModule = await import(
                pathToFileURL(fullPath).href
            );

            const command = commandModule.default;

            if (command?.data && command?.execute) {
                client.commands.set(
                    command.data.name,
                    command
                );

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

await loadCommands(path.join(__dirname, 'commands'));

logger.info(
    `Total de comandos cargados: ${client.commands.size}`
);

client.once('clientReady', () => {
    logger.success(
        `PSQ conectado como ${client.user.tag}`
    );

    logger.info(
        `Servidores conectados: ${client.guilds.cache.size}`
    );

    logger.info(
        `Comandos disponibles: ${client.commands.size}`
    );
});

// INTERACCIONES

client.on('interactionCreate', async interaction => {

    // CONTROLES DE MÚSICA
    if (
        interaction.isButton() &&
        interaction.customId.startsWith('psq_music:')
    ) {
        try {
            await handleMusicButton(interaction);
        } catch (error) {
            logger.error(
                `Error en control de música: ${error.stack || error.message}`
            );

            const response = {
                content: '❌ No se pudo ejecutar ese control.'
            };

            if (interaction.deferred) {
                await interaction.editReply(response).catch(() => {});
            } else if (interaction.replied) {
                await interaction.followUp({
                    ...response,
                    ephemeral: true
                }).catch(() => {});
            } else {
                await interaction.reply({
                    ...response,
                    ephemeral: true
                }).catch(() => {});
            }
        }

        return;
    }

    // COMANDOS SLASH
    if (!interaction.isChatInputCommand()) return;

    logger.info(
        `Interacción recibida: /${interaction.commandName}`
    );

    const command = client.commands.get(
        interaction.commandName
    );

    if (!command) {
        logger.error(
            `No se encontró el comando: /${interaction.commandName}`
        );

        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({
                content: '❌ Este comando no está disponible.',
                ephemeral: true
            }).catch(() => {});
        }

        return;
    }

    try {
        if (!interaction.inGuild()) {
            await interaction.reply({
                content: '❌ Este comando solo puede utilizarse dentro de un servidor.',
                ephemeral: true
            });

            return;
        }

        // COMANDOS PÚBLICOS
        if (command.public === true) {
            await command.execute(interaction, logger);
            return;
        }

        // SISTEMA DE RANGOS
        const member = interaction.member;
        const rank = getMemberRank(member);

        if (!rank) {
            logger.warning(
                `${interaction.user.tag} intentó utilizar /${interaction.commandName} sin rango PSQ.`
            );

            await interaction.reply({
                content: '⛔ No tienes un rango autorizado para utilizar PSQ.',
                ephemeral: true
            });

            return;
        }

        // PERMISOS
        const requiredPermission =
            commandPermissions[interaction.commandName];

        if (!requiredPermission) {
            await interaction.reply({
                content: '⛔ Este comando no tiene permisos configurados en PSQ.',
                ephemeral: true
            });

            return;
        }

        if (!hasPermission(member, requiredPermission)) {
            await interaction.reply({
                content: '⛔ Tu rango de PSQ no tiene permiso para utilizar este comando.',
                ephemeral: true
            });

            return;
        }

        logger.info(
            `${interaction.user.tag} ejecutó /${interaction.commandName} | Rango: ${rank} | Permiso: ${requiredPermission}`
        );

        await command.execute(interaction, logger);

    } catch (error) {
        logger.error(
            `Error ejecutando /${interaction.commandName}: ${error.stack || error.message}`
        );

        const response = {
            content: '❌ Ha ocurrido un error al ejecutar este comando.'
        };

        if (interaction.deferred) {
            await interaction.editReply(response).catch(() => {});
        } else if (interaction.replied) {
            await interaction.followUp({
                ...response,
                ephemeral: true
            }).catch(() => {});
        } else {
            await interaction.reply({
                ...response,
                ephemeral: true
            }).catch(() => {});
        }
    }
});

// SISTEMA DE XP Y ACTIVIDAD

client.on('messageCreate', async message => {
    try {
        if (!message.guild || message.author.bot) return;

        if (
            !message.content.trim() &&
            message.attachments.size === 0
        ) {
            return;
        }

        recordMessage(
            message.guild.id,
            message.author.id
        );

        if (message.content.trim().length < 3) return;

        const cooldownKey =
            `${message.guild.id}-${message.author.id}`;

        const now = Date.now();
        const lastMessageTime = xpCooldowns.get(cooldownKey);

        if (
            lastMessageTime &&
            now - lastMessageTime < XP_COOLDOWN
        ) {
            return;
        }

        xpCooldowns.set(cooldownKey, now);

        const earnedXp = randomInt(15, 26);

        const result = addXp(
            message.guild.id,
            message.author.id,
            earnedXp
        );

        logger.info(
            `${message.author.tag} recibió ${earnedXp} XP | Nivel ${result.level} | Servidor: ${message.guild.name}`
        );

        if (result.leveledUp) {
            logger.success(
                `${message.author.tag} alcanzó el nivel ${result.level}.`
            );

            const config = getGuildConfig(
                message.guild.id
            );

            if (!config.levelChannelId) return;

            const levelChannel = await message.guild.channels
                .fetch(config.levelChannelId)
                .catch(() => null);

            if (
                !levelChannel ||
                typeof levelChannel.send !== 'function'
            ) {
                logger.warning(
                    'No se encontró el canal de niveles configurado.'
                );

                return;
            }

            await levelChannel.send({
                content: `🎉 ¡Felicidades ${message.author}! Has alcanzado el nivel **${result.level}**.`
            });
        }

    } catch (error) {
        logger.error(
            `Error en el sistema de XP y actividad: ${error.stack || error.message}`
        );
    }
});

// BIENVENIDAS

client.on('guildMemberAdd', async member => {
    logger.event(
        `${member.user.tag} entró a ${member.guild.name}`
    );

    try {
        const config = getGuildConfig(member.guild.id);

        if (!config.welcomeChannelId) {
            logger.warning(
                'No hay canal de bienvenida configurado.'
            );

            return;
        }

        const channel = await member.guild.channels
            .fetch(config.welcomeChannelId)
            .catch(() => null);

        if (
            !channel ||
            typeof channel.send !== 'function'
        ) {
            logger.warning(
                'No se encontró el canal de bienvenida configurado.'
            );

            return;
        }

        await channel.send({
            content: `¡Bienvenido/a ${member} a **${member.guild.name}**! 🎉`
        });

        logger.success(
            `Bienvenida enviada para ${member.user.tag}`
        );

    } catch (error) {
        logger.error(
            `Error enviando bienvenida: ${error.stack || error.message}`
        );
    }
});

// DESPEDIDAS

client.on('guildMemberRemove', async member => {
    logger.event(
        `${member.user.tag} salió de ${member.guild.name}`
    );

    try {
        const config = getGuildConfig(member.guild.id);

        if (!config.goodbyeChannelId) {
            logger.warning(
                'No hay canal de despedida configurado.'
            );

            return;
        }

        const channel = await member.guild.channels
            .fetch(config.goodbyeChannelId)
            .catch(() => null);

        if (
            !channel ||
            typeof channel.send !== 'function'
        ) {
            logger.warning(
                'No se encontró el canal de despedida configurado.'
            );

            return;
        }

        await channel.send({
            content: `👋 **${member.user.username}** ha salido de **${member.guild.name}**.`
        });

        logger.success(
            `Despedida enviada para ${member.user.tag}`
        );

    } catch (error) {
        logger.error(
            `Error enviando despedida: ${error.stack || error.message}`
        );
    }
});

// EVENTOS DEL SERVIDOR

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

// ERRORES

client.on('error', error => {
    logger.error(error.stack || error.message);
});

process.on('unhandledRejection', reason => {
    logger.error(
        `Promesa rechazada: ${reason?.stack || reason}`
    );
});

process.on('uncaughtException', error => {
    logger.error(
        `Excepción no capturada: ${error.stack || error.message}`
    );
});

// INICIO

if (!process.env.DISCORD_TOKEN) {
    logger.error(
        'No se encontró DISCORD_TOKEN en las variables de entorno.'
    );

    process.exit(1);
}

client.login(process.env.DISCORD_TOKEN).catch(error => {
    logger.error(
        `Error de conexión: ${error.message}`
    );
});
