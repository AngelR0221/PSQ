
import {
    SlashCommandBuilder,
    PermissionFlagsBits
} from 'discord.js';

import { recordModLog } from '../../utils/modLog.js';

export default {
    data: new SlashCommandBuilder()
        .setName('ban')
        .setDescription('Prohíbe a un usuario entrar al servidor.')
        .setDefaultMemberPermissions(null)

        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Usuario que deseas bloquear.')
                .setRequired(true)
        )

        .addStringOption(option =>
            option
                .setName('motivo')
                .setDescription('Motivo del bloqueo.')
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
                    '❌ No puedes bloquear al propietario del servidor.'
                );
            }

            if (usuario.id === interaction.user.id) {
                return interaction.editReply(
                    '❌ No puedes bloquearte a ti mismo.'
                );
            }

            if (usuario.id === bot.id) {
                return interaction.editReply(
                    '❌ No puedes bloquear al propio bot PSQ.'
                );
            }

            const miembro = await guild.members.fetch(usuario.id).catch(() => null);

            if (miembro) {
                if (miembro.permissions.has(PermissionFlagsBits.Administrator)) {
                    return interaction.editReply(
                        '❌ No puedes bloquear a otro administrador.'
                    );
                }

                if (
                    miembro.roles.highest.comparePositionTo(bot.roles.highest) >= 0
                ) {
                    return interaction.editReply(
                        '❌ No puedo bloquear a este usuario. Su rol es igual o superior al mío.'
                    );
                }

                if (
                    miembro.roles.highest.comparePositionTo(actor.roles.highest) >= 0
                ) {
                    return interaction.editReply(
                        '❌ No puedes bloquear a un usuario con un rol igual o superior al tuyo.'
                    );
                }
            }

            if (!bot.permissions.has(PermissionFlagsBits.BanMembers)) {
                return interaction.editReply(
                    '❌ PSQ no tiene el permiso necesario para bloquear usuarios.'
                );
            }

            let notificado = true;

            try {
                await usuario.send({
                    content:
                        `🔨 **Has sido bloqueado del servidor ${guild.name}.**\n\n` +
                        `**Motivo:** ${motivo}\n` +
                        `**Moderador:** ${interaction.user.tag}`
                });
            } catch {
                notificado = false;
            }

            await guild.members.ban(usuario.id, {
                reason: `Moderador: ${interaction.user.tag} | Motivo: ${motivo}`
            });

            let registrado = true;

            try {
                recordModLog({
                    guildId: guild.id,
                    action: 'BAN',
                    user: usuario,
                    moderator: interaction.user,
                    reason: motivo
                });
            } catch (error) {
                registrado = false;

                logger.error(
                    `Error registrando BAN en modlogs: ${error.stack || error.message}`
                );
            }

            logger.command(
                `BAN: ${usuario.tag} bloqueado por ${interaction.user.tag}. Motivo: ${motivo}`
            );

            return interaction.editReply(
                `🔨 **Usuario bloqueado correctamente.**\n\n` +
                `**Usuario:** ${usuario.tag}\n` +
                `**ID:** ${usuario.id}\n` +
                `**Moderador:** ${interaction.user.tag}\n` +
                `**Motivo:** ${motivo}\n` +
                `**Notificación privada:** ${notificado ? 'Enviada' : 'No se pudo enviar'}\n` +
                `**Registro en modlogs:** ${registrado ? 'Guardado correctamente' : 'Error al guardar'}`
            );

        } catch (error) {
            logger.error(
                `Error en /ban: ${error.stack || error.message}`
            );

            return interaction.editReply(
                '❌ Ocurrió un error al intentar bloquear al usuario.'
            ).catch(() => {});
        }
    }
};
