import { SlashCommandBuilder } from 'discord.js';
import {
    getMusicAccess,
    resumeMusic
} from '../../utils/music/musicManager.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('resume')
        .setDescription('Continúa la canción pausada.'),

    async execute(interaction) {
        const access = await getMusicAccess(interaction);

        if (access.error) {
            await interaction.reply({ content: `❌ ${access.error}`, ephemeral: true });
            return;
        }

        if (!resumeMusic(access.state)) {
            await interaction.reply({ content: 'ℹ️ La canción no está pausada.', ephemeral: true });
            return;
        }

        await interaction.reply('▶️ Reproducción reanudada.');
    }
};
