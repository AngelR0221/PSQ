
import {
    SlashCommandBuilder,
    PermissionFlagsBits
} from 'discord.js';

import { recordModLog } from '../../utils/modLog.js';

export default {
    data: new SlashCommandBuilder()
        .setName('timeout')
        .setDescription('Restringe temporalmente a un usuario.')
        .setDefaultMemberPermissions(null)

        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Usuario que deseas restringir.')
                .setRequired(true)
        )

        .addIntegerOption(option =>
            option
                .setName('duracion')
                .setDescription('Duración de la restricción en minutos.')
                .setMinValue(1)
                .setMaxValue(40320)
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName('motivo')
                .setDescription('Motivo de la restricción.')
                .setRequired(true)
                .setMaxLength(500)
        ),

    async execute(interaction, logger) {
        await interaction.deferReply({ ephemeral: true });

        try {
            const usuario = interaction.options.getUser('usuario');
            const duracion = interaction.options.getInteger('duracion');
            const motivo = interaction.options.getString('motivo');

            const guild = interaction.guild;
            const actor = await guild.members.fetch(interaction.user.id);
            const bot = await guild.members.fetchMe();

            if (usuario.id === guild.ownerId) {
                return interaction.editReply(
                    '❌ No puedes restringir al propietario del servidor.'
                );
            }

            if (usuario.id === interaction.user.id) {
                return interaction.editReply(
                    '❌ No puedes restringirte a ti mismo.'
                );
            }

            const miembro = await guild.members.fetch(usuario.id).catch(() => null);

            if (!miembro) {
                return interaction.editReply(
                    '❌ Ese usuario no se encuentra en el servidor.'
                );
            }

            if (miembro.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.editReply(
                    '❌ No puedes restringir a otro administrador.'
                );
            }

            if (
                miembro.id === bot.id ||
                miembro.roles.highest.comparePositionTo(bot.roles.highest) >= 0
            ) {
                return interaction.editReply(
                    '❌ No puedo restringir a este usuario. Su rol es igual o superior al mío.'
                );
            }

            if (
                miembro.roles.highest.comparePositionTo(actor.roles.highest) >= 0
            ) {
                return interaction.editReply(
                    '❌ No puedes restringir a un usuario con un rol igual o superior al tuyo.'
                );
            }

            if (!bot.permissions.has(PermissionFlagsBits.ModerateMembers)) {
                return interaction.editReply(
                    '❌ PSQ no tiene el permiso necesario para aplicar restricciones.'
                );
            }

            let notificado = true;

            try {
                await usuario.send({
                    content:
                        `⏳ **Has recibido una restricción temporal en ${guild.name}.**\n\n` +
                        `**Duración:** ${duracion} minutos\n` +
                        `**Motivo:** ${motivo}\n` +
                        `**Moderador:** ${interaction.user.tag}`
                });
            } catch {
                notificado = false;
            }

            await miembro.timeout(
                duracion * 60 * 1000,
                `Moderador: ${interaction.user.tag} | Motivo: ${motivo}`
            );

            let registrado = true;

            try {
                recordModLog({
                    guildId: guild.id,
                    action: 'TIMEOUT',
                    user: usuario,
                    moderator: interaction.user,
                    reason: motivo,
                    duration: `${duracion} minutos`
                });
            } catch (error) {
                registrado = false;

                logger.error(
                    `Error registrando TIMEOUT en modlogs: ${error.stack || error.message}`
                );
            }

            logger.command(
                `TIMEOUT: ${usuario.tag} restringido por ${duracion} minutos por ${interaction.user.tag}. Motivo: ${motivo}`
            );

            return interaction.editReply(
                `⏳ **Restricción aplicada correctamente.**\n\n` +
                `**Usuario:** ${usuario.tag}\n` +
                `**Duración:** ${duracion} minutos\n` +
                `**Moderador:** ${interaction.user.tag}\n` +
                `**Motivo:** ${motivo}\n` +
                `**Notificación privada:** ${notificado ? 'Enviada' : 'No se pudo enviar'}\n` +
                `**Registro en modlogs:** ${registrado ? 'Guardado correctamente' : 'Error al guardar'}`
            );

        } catch (error) {
            logger.error(
                `Error en /timeout: ${error.stack || error.message}`
            );

            return interaction.editReply(
                '❌ Ocurrió un error al intentar restringir al usuario.'
            ).catch(() => {});
        }
    }
};
