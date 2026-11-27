
import {
    SlashCommandBuilder,
    PermissionFlagsBits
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
            await fs.writeFile(warningsPath, '{}', 'utf8');
        }

        const data = await fs.readFile(warningsPath, 'utf8');

        return JSON.parse(data || '{}');

    } catch (error) {
        throw new Error(`Error leyendo warnings.json: ${error.message}`);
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
        .setName('unwarn')
        .setDescription('Retira una advertencia de un usuario.')
        .setDefaultMemberPermissions(
            PermissionFlagsBits.Administrator
        )
        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Usuario al que pertenece la advertencia.')
                .setRequired(true)
        )
        .addIntegerOption(option =>
            option
                .setName('id')
                .setDescription('ID de la advertencia que deseas retirar.')
                .setMinValue(1)
                .setRequired(true)
        ),

    async execute(interaction, logger) {

        // Verificar permisos de administrador.
        if (
            !interaction.memberPermissions?.has(
                PermissionFlagsBits.Administrator
            )
        ) {
            return interaction.reply({
                content: 'No tienes permisos para utilizar este comando.',
                ephemeral: true
            });
        }

        await interaction.deferReply({
            ephemeral: true
        });

        try {
            const usuario = interaction.options.getUser('usuario');
            const warningId = interaction.options.getInteger('id');

            const warnings = await loadWarnings();

            const guildWarnings = warnings[interaction.guildId];

            if (!guildWarnings || !guildWarnings[usuario.id]) {
                return interaction.editReply({
                    content: `**${usuario.tag}** no tiene advertencias registradas.`
                });
            }

            const userWarnings = guildWarnings[usuario.id];

            const warningIndex = userWarnings.findIndex(
                warning => Number(warning.id) === warningId
            );

            if (warningIndex === -1) {
                return interaction.editReply({
                    content: `No se encontró la advertencia **#${warningId}** de ${usuario.tag}.`
                });
            }

            // Obtener información de la advertencia.
            const removedWarning = userWarnings[warningIndex];

            // Eliminar únicamente la advertencia seleccionada.
            userWarnings.splice(warningIndex, 1);

            // Eliminar el registro del usuario si no quedan advertencias.
            const remainingWarnings = userWarnings.length;

            if (remainingWarnings === 0) {
                delete guildWarnings[usuario.id];
            }

            // Guardar los cambios.
            await saveWarnings(warnings);

            // Registrar la acción.
            logger.command(
                `Advertencia #${warningId} retirada de ${usuario.tag} por ${interaction.user.tag}`
            );

            // Respuesta final.
            return interaction.editReply({
                content:
                    `**Advertencia retirada correctamente.**\n\n` +
                    `**Usuario:** ${usuario.tag}\n` +
                    `**ID de advertencia:** #${removedWarning.id}\n` +
                    `**Motivo:** ${removedWarning.motivo || 'No especificado'}\n` +
                    `**Administrador:** ${interaction.user.tag}\n` +
                    `**Advertencias restantes:** ${remainingWarnings}`
            });

        } catch (error) {

            logger.error(
                `Error al ejecutar unwarn: ${error.message}`
            );

            return interaction.editReply({
                content: 'Ocurrió un error al intentar retirar la advertencia.'
            });
        }
    }
};
