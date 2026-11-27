import { SlashCommandBuilder } from 'discord.js';

export default {
    data: new SlashCommandBuilder()
        .setName('ping')
        .setDescription('Comprueba la latencia de PSQ'),

    async execute(interaction, logger) {
        await interaction.reply({
            content: '🏓 ¡Pong! PSQ está funcionando.'
        });

        logger.command(`/ping ejecutado por ${interaction.user.tag}`);
    }
};