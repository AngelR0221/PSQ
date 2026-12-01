import { SlashCommandBuilder } from 'discord.js';
import {
    getMusicAccess,
    pauseMusic
} from '../../utils/music/musicManager.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('pause')
        .setDescription('Pausa la canción actual.'),

    async execute(interaction) {
        const access = await getMusicAccess(interaction);

        if (access.error) {
            await interaction.reply({ content: `❌ ${access.error}`, ephemeral: true });
            return;
        }

        if (!access.state.current) {
            await interaction.reply({ content: 'ℹ️ No hay ninguna canción reproduciéndose.', ephemeral: true });
            return;
        }

        if (!pauseMusic(access.state)) {
            await interaction.reply({ content: 'ℹ️ La reproducción ya está pausada o no se puede pausar.', ephemeral: true });
            return;
        }

        await interaction.reply('⏸️ Reproducción pausada.');
    }
};
