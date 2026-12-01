import { SlashCommandBuilder } from 'discord.js';
import {
    getMusicAccess,
    stopMusic
} from '../../utils/music/musicManager.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('stop')
        .setDescription('Detiene la música y vacía la cola.'),

    async execute(interaction) {
        const access = await getMusicAccess(interaction);

        if (access.error) {
            await interaction.reply({ content: `❌ ${access.error}`, ephemeral: true });
            return;
        }

        stopMusic(access.state);
        await interaction.reply('⏹️ Música detenida y cola vaciada. PSQ seguirá conectado al canal.');
    }
};
