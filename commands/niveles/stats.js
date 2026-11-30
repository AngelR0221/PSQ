
import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import {
    getUserStats
} from '../../utils/levelSystem.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('stats')
        .setDescription('Consulta las estadísticas de actividad de un miembro.')
        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Miembro que deseas consultar.')
                .setRequired(false)
        ),

    async execute(interaction) {
        const target = interaction.options.getUser('usuario')
            || interaction.user;

        const stats = getUserStats(
            interaction.guild.id,
            target.id
        );

        const progress = Math.floor(
            (stats.xpProgress /
                (stats.nextLevelXp - stats.currentLevelXp)) * 100
        );

        const filled = Math.floor(progress / 10);

        const progressBar =
            '🟩'.repeat(filled) +
            '⬛'.repeat(10 - filled);

        const embed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle(`📊 Estadísticas de ${target.username}`)
            .setThumbnail(target.displayAvatarURL())
            .addFields(
                {
                    name: '🏆 Nivel',
                    value: `**${stats.level}**`,
                    inline: true
                },
                {
                    name: '✨ XP total',
                    value: `**${stats.xp.toLocaleString('es-DO')} XP**`,
                    inline: true
                },
                {
                    name: '💬 Mensajes totales',
                    value: `**${stats.messages.toLocaleString('es-DO')}**`,
                    inline: true
                },
                {
                    name: '📅 Actividad semanal',
                    value: `**${stats.weeklyMessages.toLocaleString('es-DO')} mensajes**`,
                    inline: true
                },
                {
                    name: '⭐ XP de esta semana',
                    value: `**${stats.weeklyXp.toLocaleString('es-DO')} XP**`,
                    inline: true
                },
                {
                    name: '📈 Progreso al siguiente nivel',
                    value:
                        `${progressBar} **${progress}%**\n` +
                        `${stats.xpProgress} / ${stats.nextLevelXp - stats.currentLevelXp} XP\n` +
                        `Faltan **${stats.xpNeeded} XP**`,
                    inline: false
                }
            )
            .setFooter({
                text: 'PSQ • Estadísticas de actividad'
            })
            .setTimestamp();

        await interaction.reply({
            embeds: [embed]
        });
    }
};
