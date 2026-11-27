
import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const warningsPath = path.resolve(
    __dirname,
    '../../data/warnings.json'
);

async function loadWarnings() {
    try {
        await fs.mkdir(path.dirname(warningsPath), {
            recursive: true
        });

        try {
            await fs.access(warningsPath);
        } catch {
            await fs.writeFile(
                warningsPath,
                '{}',
                'utf8'
            );
        }

        const data = await fs.readFile(
            warningsPath,
            'utf8'
        );

        return JSON.parse(data || '{}');

    } catch (error) {
        throw new Error(
            `No se pudo cargar el historial: ${error.message}`
        );
    }
}

export default {
    data: new SlashCommandBuilder()
        .setName('warnings')
        .setDescription('Consulta el historial de advertencias de un usuario.')
        .setDefaultMemberPermissions(null)

        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Usuario del que deseas consultar las advertencias.')
                .setRequired(true)
        ),

    async execute(interaction, logger) {
        await interaction.deferReply({
            ephemeral: true
        });

        try {
            const usuario = interaction.options.getUser('usuario');

            const warnings = await loadWarnings();

            const userWarnings =
                warnings[interaction.guildId]?.[usuario.id] || [];

            if (userWarnings.length === 0) {
                return interaction.editReply({
                    content: `**${usuario.tag}** no tiene advertencias registradas.`
                });
            }

            const embed = new EmbedBuilder()
                .setColor(0xE67E22)
                .setTitle('Historial de advertencias')
                .setThumbnail(usuario.displayAvatarURL())
                .setDescription(
                    `**Usuario:** ${usuario}\n` +
                    `**ID:** \`${usuario.id}\`\n` +
                    `**Total de advertencias:** ${userWarnings.length}`
                )
                .setTimestamp()
                .setFooter({
                    text: 'PSQ | Sistema de moderación'
                });

            // Mostrar las últimas 10 advertencias.
            const recentWarnings = userWarnings.slice(-10).reverse();

            for (const warning of recentWarnings) {
                const fecha = new Date(warning.fecha);

                const fechaTexto = Number.isNaN(fecha.getTime())
                    ? 'Fecha desconocida'
                    : `<t:${Math.floor(fecha.getTime() / 1000)}:F>`;

                embed.addFields({
                    name: `Advertencia #${warning.id}`,
                    value:
                        `**Motivo:** ${warning.motivo || 'No especificado'}\n` +
                        `**Moderador:** ${warning.moderador || 'Desconocido'}\n` +
                        `**Fecha:** ${fechaTexto}`,
                    inline: false
                });
            }

            if (userWarnings.length > 10) {
                embed.addFields({
                    name: 'Información adicional',
                    value: `Se muestran las últimas 10 de ${userWarnings.length} advertencias.`,
                    inline: false
                });
            }

            await interaction.editReply({
                embeds: [embed]
            });

            logger.command(
                `Warnings consultados: ${usuario.tag} (${userWarnings.length} advertencias)`
            );

        } catch (error) {
            logger.error(
                `Error al consultar advertencias: ${error.stack || error.message}`
            );

            await interaction.editReply({
                content: 'Ocurrió un error al consultar el historial de advertencias.'
            });
        }
    }
};
