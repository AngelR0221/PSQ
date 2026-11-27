
import {
    SlashCommandBuilder,
    PermissionFlagsBits
} from 'discord.js';

import { recordModLog } from '../../utils/modLog.js';

export default {
    data: new SlashCommandBuilder()
        .setName('kick')
        .setDescription('Expulsa a un usuario del servidor.')
        .setDefaultMemberPermissions(null)

        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Usuario que deseas expulsar.')
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName('motivo')
                .setDescription('Motivo de la expulsión.')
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

            if (usuario.id === guild.ownerId) {
                return interaction.editReply(
                    '❌ No puedes expulsar al propietario del servidor.'
                );
            }

            const miembro = await guild.members.fetch(usuario.id).catch(() => null);

            if (!miembro) {
                return interaction.editReply(
                    '❌ Ese usuario no se encuentra en el servidor.'
                );
            }

            if (miembro.id === interaction.user.id) {
                return interaction.editReply(
                    '❌ No puedes expulsarte a ti mismo.'
                );
            }

            if (miembro.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.editReply(
                    '❌ No puedes expulsar a otro administrador.'
                );
            }

            if (
                miembro.id === bot.id ||
                miembro.roles.highest.comparePositionTo(bot.roles.highest) >= 0
            ) {
                return interaction.editReply(
                    '❌ No puedo expulsar a este usuario. Su rol es igual o superior al mío.'
                );
            }

            if (
                miembro.roles.highest.comparePositionTo(actor.roles.highest) >= 0
            ) {
                return interaction.editReply(
                    '❌ No puedes expulsar a un usuario con un rol igual o superior al tuyo.'
                );
            }

            if (!bot.permissions.has(PermissionFlagsBits.KickMembers)) {
                return interaction.editReply(
                    '❌ PSQ no tiene el permiso necesario para expulsar usuarios.'
                );
            }

            let notificado = true;

            try {
                await usuario.send({
                    content:
                        `👢 **Has sido expulsado del servidor ${guild.name}.**\n\n` +
                        `**Motivo:** ${motivo}\n` +
                        `**Moderador:** ${interaction.user.tag}`
                });
            } catch {
                notificado = false;
            }

            await miembro.kick(
                `Moderador: ${interaction.user.tag} | Motivo: ${motivo}`
            );

            let registrado = true;

            try {
                recordModLog({
                    guildId: guild.id,
                    action: 'KICK',
                    user: usuario,
                    moderator: interaction.user,
                    reason: motivo
                });
            } catch (error) {
                registrado = false;

                logger.error(
                    `Error registrando KICK en modlogs: ${error.stack || error.message}`
                );
            }

            logger.command(
                `KICK: ${usuario.tag} expulsado por ${interaction.user.tag}. Motivo: ${motivo}`
            );

            return interaction.editReply(
                `👢 **Usuario expulsado correctamente.**\n\n` +
                `**Usuario:** ${usuario.tag}\n` +
                `**Moderador:** ${interaction.user.tag}\n` +
                `**Motivo:** ${motivo}\n` +
                `**Notificación privada:** ${notificado ? 'Enviada' : 'No se pudo enviar'}\n` +
                `**Registro en modlogs:** ${registrado ? 'Guardado correctamente' : 'Error al guardar'}`
            );

        } catch (error) {
            logger.error(
                `Error en /kick: ${error.stack || error.message}`
            );

            return interaction.editReply(
                '❌ Ocurrió un error al intentar expulsar al usuario.'
            ).catch(() => {});
        }
    }
};
