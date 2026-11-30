
import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import {
    getUserLevel
} from '../../utils/levelSystem.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('rank')
        .setDescription('Consulta tu nivel y experiencia.')
        .addUserOption(option =>
            option
                .setName('usuario')
                .setDescription('Usuario cuyo nivel deseas consultar.')
                .setRequired(false)
        ),

    async execute(interaction) {
        const target = interaction.options.getUser('usuario')
            || interaction.user;

        const stats = getUserLevel(
            interaction.guild.id,
            target.id
        );

        const progress = Math.floor(
            (stats.xpProgress / (stats.nextLevelXp - stats.currentLevelXp)) * 100
        );

        const progressBar = (() => {
            const filled = Math.floor(progress / 10);
            return '🟩'.repeat(filled) + '⬛'.repeat(10 - filled);
        })();

        const embed = new EmbedBuilder()
            .setColor('#E67E22')
            .setTitle(`📊 Nivel de ${target.username}`)
            .setThumbnail(target.displayAvatarURL())
            .addFields(
                {
                    name: '🏆 Nivel actual',
                    value: `**${stats.level}**`,
                    inline: true
                },
                {
                    name: '✨ Experiencia total',
                    value: `**${stats.xp} XP**`,
                    inline: true
                },
                {
                    name: '📈 Progreso',
                    value:
                        `${progressBar} **${progress}%**\n` +
                        `${stats.xpProgress} / ${stats.nextLevelXp - stats.currentLevelXp} XP\n` +
                        `Faltan **${stats.xpNeeded} XP** para el siguiente nivel.`,
                    inline: false
                }
            )
            .setFooter({
                text: 'PSQ • Sistema de niveles'
            })
            .setTimestamp();

        await interaction.reply({
            embeds: [embed]
        });
    }
};
