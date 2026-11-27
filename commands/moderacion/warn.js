
import {
    SlashCommandBuilder,
    PermissionFlagsBits
} from 'discord.js';

import fs from 'node:fs';
import path from 'node:path';
import { recordModLog } from '../../utils/modLog.js';

const dataDirectory = path.join(process.cwd(), 'data');
const warningsFile = path.join(dataDirectory, 'warnings.json');

function loadWarnings() {
    if (!fs.existsSync(dataDirectory)) {
        fs.mkdirSync(dataDirectory, { recursive: true });
    }

    if (!fs.existsSync(warningsFile)) {
        fs.writeFileSync(warningsFile, '{}', 'utf8');
    }

    return JSON.parse(fs.readFileSync(warningsFile, 'utf8'));
}

function saveWarnings(warnings) {
    fs.writeFileSync(
        warningsFile,
        JSON.stringify(warnings, null, 4),
        'utf8'
    );
}

export default {
    data: new SlashCommandBuilder()
        .setName('warn')
        .setDescription('Registra una advertencia a un miembro')
        .setDefaultMemberPermissions(null)

        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Usuario que recibirá la advertencia')
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName('motivo')
                .setDescription('Motivo de la advertencia')
                .setMaxLength(512)
                .setRequired(true)
        ),

    async execute(interaction, logger) {
        const usuario = interaction.options.getUser('usuario');
        const motivo = interaction.options.getString('motivo');

        if (usuario.id === interaction.user.id) {
            return interaction.reply({
                content: '❌ No puedes advertirte a ti mismo.',
                ephemeral: true
            });
        }

        if (usuario.bot) {
            return interaction.reply({
                content: '❌ No puedes advertir a un bot.',
                ephemeral: true
            });
        }

        try {
            const miembro = await interaction.guild.members.fetch(usuario.id);

            if (miembro.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({
                    content: '❌ No puedes advertir a un administrador.',
                    ephemeral: true
                });
            }

            const warnings = loadWarnings();
            const guildId = interaction.guild.id;
            const userId = usuario.id;

            if (!warnings[guildId]) {
                warnings[guildId] = {};
            }

            if (!warnings[guildId][userId]) {
                warnings[guildId][userId] = [];
            }

            const advertencia = {
                id: warnings[guildId][userId].length + 1,
                motivo,
                moderador: interaction.user.tag,
                moderadorId: interaction.user.id,
                fecha: new Date().toISOString()
            };

            warnings[guildId][userId].push(advertencia);
            saveWarnings(warnings);

            const registro = recordModLog({
                guildId,
                action: 'WARN',
                user: usuario,
                moderator: interaction.user,
                reason: motivo
            });

            let notificado = true;

            try {
                await usuario.send({
                    content:
                        `⚠️ **Has recibido una advertencia en ${interaction.guild.name}.**\n\n` +
                        `**Motivo:** ${motivo}\n` +
                        `**Moderador:** ${interaction.user.tag}`
                });
            } catch {
                notificado = false;
            }

            await interaction.reply({
                content:
                    `⚠️ **Advertencia registrada correctamente.**\n\n` +
                    `**Usuario:** ${usuario.tag}\n` +
                    `**Número de advertencia:** ${advertencia.id}\n` +
                    `**Motivo:** ${motivo}\n` +
                    `**Moderador:** ${interaction.user.tag}\n` +
                    `**ID del registro:** ${registro.id}\n` +
                    `**Notificación privada:** ${notificado ? 'Enviada' : 'No se pudo enviar'}`
            });

            logger.command(
                `${interaction.user.tag} advirtió a ${usuario.tag}. Advertencia #${advertencia.id}. Motivo: ${motivo}`
            );

        } catch (error) {
            logger.error(`Error en /warn: ${error.stack || error.message}`);

            const response = {
                content: '❌ No se pudo registrar la advertencia.',
                ephemeral: true
            };

            if (interaction.replied || interaction.deferred) {
                await interaction.followUp(response).catch(() => {});
            } else {
                await interaction.reply(response).catch(() => {});
            }
        }
    }
};
