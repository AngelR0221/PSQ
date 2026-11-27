
import {
    SlashCommandBuilder,
    PermissionFlagsBits
} from 'discord.js';

import { recordModLog } from '../../utils/modLog.js';

export default {
    data: new SlashCommandBuilder()
        .setName('clear')
        .setDescription('Elimina una cantidad determinada de mensajes.')
        .setDefaultMemberPermissions(null)

        .addIntegerOption(option =>
            option
                .setName('cantidad')
                .setDescription('Cantidad de mensajes que deseas eliminar.')
                .setMinValue(1)
                .setMaxValue(100)
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName('motivo')
                .setDescription('Motivo de la limpieza.')
                .setRequired(true)
                .setMaxLength(500)
        ),

    async execute(interaction, logger) {
        await interaction.deferReply({ ephemeral: true });

        try {
            const cantidad = interaction.options.getInteger('cantidad');
            const motivo = interaction.options.getString('motivo');

            const canal = interaction.channel;
            const bot = await interaction.guild.members.fetchMe();

            if (!canal || !canal.isTextBased() || !canal.messages) {
                return interaction.editReply(
                    '❌ Este comando solo puede utilizarse en canales de texto.'
                );
            }

            if (!canal.permissionsFor(bot).has(PermissionFlagsBits.ManageMessages)) {
                return interaction.editReply(
                    '❌ PSQ no tiene permiso para administrar mensajes en este canal.'
                );
            }

            const mensajes = await canal.messages.fetch({ limit: cantidad });

            const eliminables = mensajes.filter(mensaje =>
                Date.now() - mensaje.createdTimestamp < 14 * 24 * 60 * 60 * 1000
            );

            if (eliminables.size === 0) {
                return interaction.editReply(
                    '❌ No se encontraron mensajes recientes que puedan eliminarse.'
                );
            }

            const eliminados = await canal.bulkDelete(eliminables, true);

            let registrado = true;

            try {
                recordModLog({
                    guildId: interaction.guild.id,
                    action: 'CLEAR',
                    user: {
                        id: canal.id,
                        tag: `#${canal.name}`
                    },
                    moderator: interaction.user,
                    reason: motivo,
                    duration: `${eliminados.size} mensajes`
                });
            } catch (error) {
                registrado = false;

                logger.error(
                    `Error registrando CLEAR en modlogs: ${error.stack || error.message}`
                );
            }

            logger.command(
                `CLEAR: ${interaction.user.tag} eliminó ${eliminados.size} mensajes en #${canal.name}. Motivo: ${motivo}`
            );

            return interaction.editReply(
                `🧹 **Limpieza completada.**\n\n` +
                `**Canal:** #${canal.name}\n` +
                `**Mensajes eliminados:** ${eliminados.size}\n` +
                `**Moderador:** ${interaction.user.tag}\n` +
                `**Motivo:** ${motivo}\n` +
                `**Registro en modlogs:** ${registrado ? 'Guardado correctamente' : 'Error al guardar'}`
            );

        } catch (error) {
            logger.error(
                `Error en /clear: ${error.stack || error.message}`
            );

            return interaction.editReply(
                '❌ Ocurrió un error al intentar eliminar los mensajes.'
            ).catch(() => {});
        }
    }
};
