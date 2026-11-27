
import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const modLogsPath = path.resolve(
    __dirname,
    '../../data/modlogs.json'
);

async function loadModLogs() {
    try {
        const data = await fs.readFile(modLogsPath, 'utf8');
        return JSON.parse(data || '{}');
    } catch (error) {
        if (error.code === 'ENOENT') {
            return {};
        }

        throw error;
    }
}

export default {
    data: new SlashCommandBuilder()
        .setName('modlogs')
        .setDescription('Consulta los registros de moderación.')
        .setDefaultMemberPermissions(null)

        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Usuario cuyo historial deseas consultar.')
                .setRequired(false)
        ),

    async execute(interaction, logger) {
        await interaction.deferReply({
            ephemeral: true
        });

        try {
            const usuario = interaction.options.getUser('usuario');

            const logs = await loadModLogs();

            let records = logs[interaction.guildId] || [];

            if (usuario) {
                records = records.filter(
                    record => record.userId === usuario.id
                );
            }

            if (records.length === 0) {
                return interaction.editReply({
                    content: usuario
                        ? `No existen registros de moderación para ${usuario.tag}.`
                        : 'Todavía no existen registros de moderación.'
                });
            }

            const recentRecords = records.slice(-10).reverse();

            const embed = new EmbedBuilder()
                .setColor(0x3498DB)
                .setTitle('Registros de moderación')
                .setDescription(
                    usuario
                        ? `Historial de **${usuario.tag}**`
                        : 'Últimas acciones de moderación del servidor.'
                )
                .setFooter({
                    text: `PSQ | ${records.length} registros encontrados`
                })
                .setTimestamp();

            for (const record of recentRecords) {
                const date = new Date(record.timestamp);

                const dateText = Number.isNaN(date.getTime())
                    ? 'Fecha desconocida'
                    : `<t:${Math.floor(date.getTime() / 1000)}:F>`;

                embed.addFields({
                    name: `${record.action || 'ACCIÓN'} | ${record.userTag || 'Usuario desconocido'}`,
                    value:
                        `**ID:** \`${record.id || 'N/A'}\`\n` +
                        `**Usuario:** <@${record.userId}>\n` +
                        `**Moderador:** <@${record.moderatorId}>\n` +
                        `**Motivo:** ${record.reason || 'No especificado'}\n` +
                        `**Duración:** ${record.duration ?? 'No aplica'}\n` +
                        `**Fecha:** ${dateText}`,
                    inline: false
                });
            }

            if (records.length > 10) {
                embed.addFields({
                    name: 'Información adicional',
                    value: `Se muestran los últimos 10 de ${records.length} registros.`
                });
            }

            return interaction.editReply({
                embeds: [embed]
            });

        } catch (error) {
            logger.error(
                `Error al consultar modlogs: ${error.stack || error.message}`
            );

            return interaction.editReply({
                content: 'Ocurrió un error al consultar los registros de moderación.'
            });
        }
    }
};
