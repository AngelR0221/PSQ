
import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import {
    getWeeklyLeaderboard
} from '../../utils/levelSystem.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('leaderboard-semanal')
        .setDescription('Muestra el ranking semanal de experiencia.'),

    async execute(interaction) {
        await interaction.deferReply();

        const leaderboard = getWeeklyLeaderboard(
            interaction.guild.id,
            10
        );

        if (leaderboard.length === 0) {
            return interaction.editReply({
                content: '📊 Todavía no hay actividad registrada en el ranking de esta semana.'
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

            const medal = medals[i] || `**${i + 1}.**`;

            ranking.push(
                `${medal} **${username}**\n` +
                `✨ ${entry.weeklyXp.toLocaleString('es-DO')} XP esta semana\n` +
                `🏆 Nivel ${entry.level} • ${entry.totalXp.toLocaleString('es-DO')} XP totales`
            );
        }

        const embed = new EmbedBuilder()
            .setColor('#3498DB')
            .setTitle('📅 Ranking semanal de PSQ')
            .setDescription(ranking.join('\n\n'))
            .setFooter({
                text: 'PSQ • La clasificación se reinicia cada lunes'
            })
            .setTimestamp();

        await interaction.editReply({
            embeds: [embed]
        });
    }
};
