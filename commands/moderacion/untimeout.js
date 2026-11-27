
import {
    SlashCommandBuilder,
    PermissionFlagsBits
} from 'discord.js';

import { recordModLog } from '../../utils/modLog.js';

export default {
    data: new SlashCommandBuilder()
        .setName('untimeout')
        .setDescription('Retira la restricción temporal de un usuario.')
        .setDefaultMemberPermissions(null)

        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Usuario al que deseas retirar la restricción.')
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName('motivo')
                .setDescription('Motivo por el que retiras la restricción.')
                .setRequired(true)
                .setMaxLength(500)
        ),

    async execute(interaction, logger) {
        await interaction.deferReply({ ephemeral: true });

        try {
            const usuario = interaction.options.getUser('usuario');
            const motivo = interaction.options.getString('motivo');

            const guild = interaction.guild;
            const actor = await guild.members.fetch(interaction.user.id);
            const bot = await guild.members.fetchMe();

            if (usuario.id === interaction.user.id) {
                return interaction.editReply(
                    '❌ No puedes retirar tu propia restricción.'
                );
            }

            if (usuario.id === guild.ownerId) {
                return interaction.editReply(
                    '❌ No puedes modificar la restricción del propietario.'
                );
            }

            const miembro = await guild.members.fetch(usuario.id).catch(() => null);

            if (!miembro) {
                return interaction.editReply(
                    '❌ Ese usuario no se encuentra en el servidor.'
                );
            }

            if (!miembro.isCommunicationDisabled()) {
                return interaction.editReply(
                    '❌ Este usuario no tiene una restricción activa.'
                );
            }

            if (
                miembro.id === bot.id ||
                miembro.roles.highest.comparePositionTo(bot.roles.highest) >= 0
            ) {
                return interaction.editReply(
                    '❌ No puedo retirar la restricción de este usuario. Su rol es igual o superior al mío.'
                );
            }

            if (
                miembro.roles.highest.comparePositionTo(actor.roles.highest) >= 0
            ) {
                return interaction.editReply(
                    '❌ No puedes modificar a un usuario con un rol igual o superior al tuyo.'
                );
            }

            if (!bot.permissions.has(PermissionFlagsBits.ModerateMembers)) {
                return interaction.editReply(
                    '❌ PSQ no tiene el permiso necesario para retirar restricciones.'
                );
            }

            // Retirar la restricción.
            await miembro.timeout(
                null,
                `Restricción retirada por ${interaction.user.tag} | Motivo: ${motivo}`
            );

            // Notificar al usuario.
            let notificado = true;

            try {
                await usuario.send({
                    content:
                        `✅ **Tu restricción temporal ha sido retirada en ${guild.name}.**\n\n` +
                        `**Motivo:** ${motivo}\n` +
                        `**Moderador:** ${interaction.user.tag}`
                });
            } catch {
                notificado = false;
            }

            // Registrar en modlogs.
            let registrado = true;

            try {
                recordModLog({
                    guildId: guild.id,
                    action: 'UNTIMEOUT',
                    user: usuario,
                    moderator: interaction.user,
                    reason: motivo,
                    duration: null
                });
            } catch (error) {
                registrado = false;

                logger.error(
                    `Error registrando UNTIMEOUT en modlogs: ${error.stack || error.message}`
                );
            }

            logger.command(
                `UNTIMEOUT: restricción retirada a ${usuario.tag} por ${interaction.user.tag}. Motivo: ${motivo}`
            );

            return interaction.editReply(
                `✅ **Restricción retirada correctamente.**\n\n` +
                `**Usuario:** ${usuario.tag}\n` +
                `**Moderador:** ${interaction.user.tag}\n` +
                `**Motivo:** ${motivo}\n` +
                `**Notificación privada:** ${notificado ? 'Enviada' : 'No se pudo enviar'}\n` +
                `**Registro en modlogs:** ${registrado ? 'Guardado correctamente' : 'Error al guardar'}`
            );

        } catch (error) {
            logger.error(
                `Error en /untimeout: ${error.stack || error.message}`
            );

            return interaction.editReply(
                '❌ Ocurrió un error al intentar retirar la restricción.'
            ).catch(() => {});
        }
    }
};
