import { SlashCommandBuilder } from 'discord.js';
import {
    getMusicAccess,
    leaveMusic
} from '../../utils/music/musicManager.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('leave')
        .setDescription('Desconecta a PSQ del canal de voz.'),

    async execute(interaction) {
        const access = await getMusicAccess(interaction);

        if (access.error) {
            await interaction.reply({ content: `❌ ${access.error}`, ephemeral: true });
            return;
        }

        leaveMusic(interaction.guild.id);
        await interaction.reply('👋 PSQ se ha desconectado del canal de voz.');
    }
};
