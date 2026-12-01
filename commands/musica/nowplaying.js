import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getMusicAccess } from '../../utils/music/musicManager.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('nowplaying')
        .setDescription('Muestra la canción que está sonando.'),

    async execute(interaction) {
        const access = await getMusicAccess(interaction);

        if (access.error) {
            await interaction.reply({ content: `❌ ${access.error}`, ephemeral: true });
            return;
        }

        const track = access.state.current;

        if (!track) {
            await interaction.reply('ℹ️ No hay ninguna canción reproduciéndose.');
            return;
        }

        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('🎶 Reproduciendo ahora')
            .setDescription(`[${track.title}](${track.url})`)
            .addFields(
                { name: 'Duración', value: track.duration, inline: true },
                { name: 'Solicitada por', value: track.requester, inline: true }
            );

        if (track.thumbnail) {
            embed.setThumbnail(track.thumbnail);
        }

        await interaction.reply({ embeds: [embed] });
    }
};
