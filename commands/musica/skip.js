import { SlashCommandBuilder } from 'discord.js';
import {
    getMusicAccess,
    skipMusic
} from '../../utils/music/musicManager.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('skip')
        .setDescription('Salta a la siguiente canción.'),

    async execute(interaction) {
        const access = await getMusicAccess(interaction);

        if (access.error) {
            await interaction.reply({ content: `❌ ${access.error}`, ephemeral: true });
            return;
        }

        if (!skipMusic(access.state)) {
            await interaction.reply({ content: 'ℹ️ No hay ninguna canción para saltar.', ephemeral: true });
            return;
        }

        await interaction.reply('⏭️ Canción saltada.');
    }
};
