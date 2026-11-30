
import {
    SlashCommandBuilder,
    ChannelType
} from 'discord.js';

import {
    getGuildConfig,
    setGuildChannel
} from '../../utils/guildConfig.js';

export default {
    data: new SlashCommandBuilder()
        .setName('config')
        .setDescription('Configura los módulos de PSQ.')

        .addSubcommand(subcommand =>
            subcommand
                .setName('canales')
                .setDescription('Configura los canales de PSQ.')

                .addChannelOption(option =>
                    option
                        .setName('bienvenida')
                        .setDescription('Canal para nuevos miembros.')
                        .addChannelTypes(
                            ChannelType.GuildText,
                            ChannelType.GuildAnnouncement
                        )
                )

                .addChannelOption(option =>
                    option
                        .setName('despedida')
                        .setDescription('Canal para despedidas.')
                        .addChannelTypes(
                            ChannelType.GuildText,
                            ChannelType.GuildAnnouncement
                        )
                )

                .addChannelOption(option =>
                    option
                        .setName('niveles')
                        .setDescription('Canal para anuncios de niveles.')
                        .addChannelTypes(
                            ChannelType.GuildText,
                            ChannelType.GuildAnnouncement
                        )
                )

                .addChannelOption(option =>
                    option
                        .setName('modlogs')
                        .setDescription('Canal para registros de moderación.')
                        .addChannelTypes(
                            ChannelType.GuildText,
                            ChannelType.GuildAnnouncement
                        )
                )
        )

        .addSubcommand(subcommand =>
            subcommand
                .setName('ver')
                .setDescription('Consulta los canales configurados.')
        ),

    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();

        if (subcommand === 'ver') {
            const config = getGuildConfig(interaction.guildId);

            const formatChannel = id =>
                id ? `<#${id}>` : '`No configurado`';

            return interaction.reply({
                embeds: [{
                    color: 0x5865F2,
                    title: 'Configuración de PSQ',
                    description: 'Canales configurados para este servidor.',
                    fields: [
                        {
                            name: 'Bienvenidas',
                            value: formatChannel(config.welcomeChannelId),
                            inline: true
                        },
                        {
                            name: 'Despedidas',
                            value: formatChannel(config.goodbyeChannelId),
                            inline: true
                        },
                        {
                            name: 'Subida de niveles',
                            value: formatChannel(config.levelChannelId),
                            inline: true
                        },
                        {
                            name: 'Registros de moderación',
                            value: formatChannel(config.modlogsChannelId),
                            inline: true
                        }
                    ],
                    footer: {
                        text: 'PSQ • Configuración del servidor'
                    }
                }],
                ephemeral: true
            });
        }

        if (subcommand === 'canales') {
            const options = [
                {
                    option: 'bienvenida',
                    key: 'welcomeChannelId',
                    label: 'Bienvenidas'
                },
                {
                    option: 'despedida',
                    key: 'goodbyeChannelId',
                    label: 'Despedidas'
                },
                {
                    option: 'niveles',
                    key: 'levelChannelId',
                    label: 'Subida de niveles'
                },
                {
                    option: 'modlogs',
                    key: 'modlogsChannelId',
                    label: 'Registros de moderación'
                }
            ];

            const selected = options
                .map(item => ({
                    ...item,
                    channel: interaction.options.getChannel(item.option)
                }))
                .filter(item => item.channel);

            if (selected.length === 0) {
                return interaction.reply({
                    content: '❌ Debes seleccionar al menos un canal para configurar.',
                    ephemeral: true
                });
            }

            for (const item of selected) {
                setGuildChannel(
                    interaction.guildId,
                    item.key,
                    item.channel.id
                );
            }

            const description = selected
                .map(item => `**${item.label}:** ${item.channel}`)
                .join('\n');

            return interaction.reply({
                embeds: [{
                    color: 0x57F287,
                    title: 'Configuración actualizada',
                    description,
                    footer: {
                        text: 'PSQ • Configuración guardada correctamente'
                    }
                }],
                ephemeral: true
            });
        }
    }
};
