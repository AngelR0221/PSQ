import { SlashCommandBuilder } from 'discord.js';
import { getMusicAccess } from '../../utils/music/musicManager.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('queue')
        .setDescription('Muestra la cola de reproducción.'),

    async execute(interaction) {
        const access = await getMusicAccess(interaction);

        if (access.error) {
            await interaction.reply({ content: `❌ ${access.error}`, ephemeral: true });
            return;
        }

        const { state } = access;
        const lines = [];

        if (state.current) {
            lines.push(`🎵 **Sonando ahora:** [${state.current.title}](${state.current.url}) — ${state.current.duration}`);
        }

        const upcoming = state.queue.slice(0, 10);

        if (upcoming.length) {
            lines.push('', '**Siguientes canciones:**');

            upcoming.forEach((track, index) => {
                lines.push(`**${index + 1}.** [${track.title}](${track.url}) — ${track.duration}`);
            });
        }

        if (!lines.length) {
            await interaction.reply('📭 La cola está vacía.');
            return;
        }

        const remaining = state.queue.length - upcoming.length;

        if (remaining > 0) {
            lines.push('', `… y **${remaining}** canción(es) más.`);
        }

        await interaction.reply({
            content: `📜 **Cola musical de PSQ**\n${lines.join('\n')}`
        });
    }
};
