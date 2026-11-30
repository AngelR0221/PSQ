
import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import {
    getLeaderboard
} from '../../utils/levelSystem.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('leaderboard')
        .setDescription('Muestra el ranking de niveles del servidor.'),

    async execute(interaction) {
        await interaction.deferReply();

        const leaderboard = getLeaderboard(
            interaction.guild.id,
            10
        );

        if (leaderboard.length === 0) {
            return interaction.editReply({
                content: '📊 Todavía no hay usuarios registrados en el ranking.'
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
                `Nivel ${entry.level} • ${entry.xp.toLocaleString('es-DO')} XP`
            );
        }

        const embed = new EmbedBuilder()
            .setColor('#E67E22')
            .setTitle('🏆 Ranking de niveles de PSQ')
            .setDescription(ranking.join('\n\n'))
            .setFooter({
                text: 'PSQ • Top 10 del servidor'
            })
            .setTimestamp();

        await interaction.editReply({
            embeds: [embed]
        });
    }
};
