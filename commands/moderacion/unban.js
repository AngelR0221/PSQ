
import {
    SlashCommandBuilder,
    PermissionFlagsBits
} from 'discord.js';

import { recordModLog } from '../../utils/modLog.js';

export default {
    data: new SlashCommandBuilder()
        .setName('unban')
        .setDescription('Retira el bloqueo de un usuario.')
        .setDefaultMemberPermissions(null)

        .addStringOption(option =>
            option
                .setName('usuario_id')
                .setDescription('ID del usuario al que deseas desbloquear.')
                .setRequired(true)
                .setMinLength(17)
                .setMaxLength(20)
        )

        .addStringOption(option =>
            option
                .setName('motivo')
                .setDescription('Motivo del desbloqueo.')
                .setRequired(true)
                .setMaxLength(500)
        ),

    async execute(interaction, logger) {
        await interaction.deferReply({ ephemeral: true });

        try {
            const usuarioId = interaction.options.getString('usuario_id').trim();
            const motivo = interaction.options.getString('motivo');

            const guild = interaction.guild;
            const bot = await guild.members.fetchMe();

            // Comprobar que el ID tenga un formato válido.
            if (!/^\d{17,20}$/.test(usuarioId)) {
                return interaction.editReply(
                    '❌ El ID proporcionado no es válido.'
                );
            }

            // Comprobar los permisos del bot.
            if (!bot.permissions.has(PermissionFlagsBits.BanMembers)) {
                return interaction.editReply(
                    '❌ PSQ no tiene el permiso necesario para retirar baneos.'
                );
            }

            // Comprobar si el usuario está baneado.
            const usuarioBaneado = await guild.bans.fetch(usuarioId).catch(() => null);

            if (!usuarioBaneado) {
                return interaction.editReply(
                    '❌ Este usuario no está baneado en el servidor.'
                );
            }

            // Retirar el baneo.
            await guild.members.unban(
                usuarioId,
                `Moderador: ${interaction.user.tag} | Motivo: ${motivo}`
            );

            // Registrar el desbloqueo en el historial general.
            let registrado = true;

            try {
                recordModLog({
                    guildId: guild.id,
                    action: 'UNBAN',
                    user: usuarioBaneado.user,
                    moderator: interaction.user,
                    reason: motivo
                });
            } catch (error) {
                registrado = false;

                logger.error(
                    `Error registrando UNBAN en modlogs: ${error.stack || error.message}`
                );
            }

            logger.command(
                `UNBAN: ${usuarioBaneado.user.tag} desbloqueado por ${interaction.user.tag}. Motivo: ${motivo}`
            );

            return interaction.editReply(
                `✅ **Usuario desbloqueado correctamente.**\n\n` +
                `**Usuario:** ${usuarioBaneado.user.tag}\n` +
                `**ID:** ${usuarioId}\n` +
                `**Moderador:** ${interaction.user.tag}\n` +
                `**Motivo:** ${motivo}\n` +
                `**Registro en modlogs:** ${registrado ? 'Guardado correctamente' : 'Error al guardar'}`
            );

        } catch (error) {
            logger.error(
                `Error en /unban: ${error.stack || error.message}`
            );

            return interaction.editReply(
                '❌ Ocurrió un error al intentar desbloquear al usuario.'
            ).catch(() => {});
        }
    }
};
