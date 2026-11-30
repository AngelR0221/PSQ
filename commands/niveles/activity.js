
import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import {
    getActivityLeaderboard
} from '../../utils/levelSystem.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('activity')
        .setDescription('Muestra el ranking semanal de actividad del servidor.'),

    async execute(interaction) {
        await interaction.deferReply();

        const leaderboard = getActivityLeaderboard(
            interaction.guild.id,
            10
        );

        if (leaderboard.length === 0) {
            return interaction.editReply({
                content: '📊 Todavía no hay mensajes registrados esta semana.'
            });
        }

        const medals = ['🥇', '🥈', '🥉'];
        const ranking = [];

        for (let i = 0; i < leaderboard.length; i++) {
            const entry = leaderboard[i];

            const member = await interaction.guild.members.fetch(
                entry.userId
            ).catch(() => null);

            const username = member
                ? member.displayName
                : `Usuario desconocido (${entry.userId})`;

            const position = medals[i] || `**${i + 1}.**`;

            ranking.push(
                `${position} **${username}**\n` +
                `💬 ${entry.weeklyMessages.toLocaleString('es-DO')} mensajes esta semana\n` +
                `🏆 Nivel ${entry.level} • ${entry.xp.toLocaleString('es-DO')} XP totales`
            );
        }

        const embed = new EmbedBuilder()
            .setColor('#2ECC71')
            .setTitle('📊 Actividad semanal de PSQ')
            .setDescription(ranking.join('\n\n'))
            .setFooter({
                text: 'PSQ • Top 10 de actividad semanal'
            })
            .setTimestamp();

        await interaction.editReply({
            embeds: [embed]
        });
    }
};
