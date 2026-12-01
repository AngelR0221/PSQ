import { SlashCommandBuilder } from 'discord.js';
import {
    getMusicAccess,
    setMusicVolume
} from '../../utils/music/musicManager.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('volume')
        .setDescription('Cambia el volumen de la música.')
        .addIntegerOption(option =>
            option
                .setName('nivel')
                .setDescription('Volumen entre 0 y 100.')
                .setMinValue(0)
                .setMaxValue(100)
                .setRequired(true)
        ),

    async execute(interaction) {
        const access = await getMusicAccess(interaction);

        if (access.error) {
            await interaction.reply({ content: `❌ ${access.error}`, ephemeral: true });
            return;
        }

        const volume = interaction.options.getInteger('nivel', true);
        const applied = setMusicVolume(access.state, volume);

        await interaction.reply(`🔊 Volumen ajustado al **${applied}%**.`);
    }
};
