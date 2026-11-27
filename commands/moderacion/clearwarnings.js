
import {
    SlashCommandBuilder
} from 'discord.js';

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordModLog } from '../../utils/modLog.js';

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
            await fs.writeFile(warningsPath, '{}', 'utf8');
        }

        const data = await fs.readFile(warningsPath, 'utf8');

        return JSON.parse(data || '{}');

    } catch (error) {
        throw new Error(
            `Error leyendo warnings.json: ${error.message}`
        );
    }
}

async function saveWarnings(warnings) {
    await fs.writeFile(
        warningsPath,
        JSON.stringify(warnings, null, 4),
        'utf8'
    );
}

export default {
    data: new SlashCommandBuilder()
        .setName('clearwarnings')
        .setDescription('Elimina todas las advertencias de un usuario.')
        .setDefaultMemberPermissions(null)

        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Usuario cuyo historial deseas limpiar.')
                .setRequired(true)
        )

        .addBooleanOption(option =>
            option
                .setName('confirmar')
                .setDescription('Confirma la eliminación de todas las advertencias.')
                .setRequired(true)
        ),

    async execute(interaction, logger) {
        const usuario = interaction.options.getUser('usuario');
        const confirmar = interaction.options.getBoolean('confirmar');

        if (!confirmar) {
            return interaction.reply({
                content: 'Operación cancelada. No se eliminó ninguna advertencia.',
                ephemeral: true
            });
        }

        await interaction.deferReply({
            ephemeral: true
        });

        try {
            const warnings = await loadWarnings();

            const guildWarnings = warnings[interaction.guildId];

            if (!guildWarnings || !guildWarnings[usuario.id]) {
                return interaction.editReply({
                    content: `**${usuario.tag}** no tiene advertencias registradas.`
                });
            }

            const totalWarnings = guildWarnings[usuario.id].length;

            delete guildWarnings[usuario.id];

            await saveWarnings(warnings);

            let registrado = true;

            try {
                recordModLog({
                    guildId: interaction.guildId,
                    action: 'CLEAR_WARNINGS',
                    user: usuario,
                    moderator: interaction.user,
                    reason: `Eliminación de ${totalWarnings} advertencias`
                });
            } catch (error) {
                registrado = false;

                logger.error(
                    `Error registrando CLEAR_WARNINGS: ${error.stack || error.message}`
                );
            }

            logger.command(
                `Historial de advertencias eliminado: ${usuario.tag} (${totalWarnings} advertencias) por ${interaction.user.tag}`
            );

            return interaction.editReply({
                content:
                    `**Historial de advertencias eliminado correctamente.**\n\n` +
                    `**Usuario:** ${usuario.tag}\n` +
                    `**Advertencias eliminadas:** ${totalWarnings}\n` +
                    `**Moderador:** ${interaction.user.tag}\n` +
                    `**Registro en modlogs:** ${registrado ? 'Guardado correctamente' : 'Error al guardar'}\n` +
                    `**Estado:** Historial limpio.`
            });

        } catch (error) {
            logger.error(
                `Error al ejecutar clearwarnings: ${error.stack || error.message}`
            );

            return interaction.editReply({
                content: 'Ocurrió un error al intentar limpiar el historial de advertencias.'
            });
        }
    }
};
