
import { SlashCommandBuilder } from 'discord.js';

import {
    enqueueTrack,
    getMemberVoiceChannel
} from '../../utils/music/musicManager.js';

import {
    publishMusicPanel
} from '../../utils/music/musicControls.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('play')
        .setDescription('Reproduce una canción de YouTube por nombre o enlace.')
        .addStringOption(option =>
            option
                .setName('busqueda')
                .setDescription('Nombre de la canción o enlace de YouTube.')
                .setRequired(true)
        ),

    async execute(interaction) {
        try {
            const search = interaction.options
                .getString('busqueda', true)
                .trim();

            if (!search) {
                await interaction.reply({
                    content: '❌ Escribe el nombre de una canción o pega un enlace.',
                    ephemeral: true
                });
                return;
            }

            // Reconocemos la interacción antes de realizar búsquedas
            // o esperar operaciones de red.
            await interaction.deferReply();

            const voiceChannel = await getMemberVoiceChannel(interaction);

            if (!voiceChannel) {
                await interaction.editReply({
                    content: '🔊 Primero debes entrar a un canal de voz.'
                });
                return;
            }

            await interaction.editReply({
                content: '🔎 Buscando canción y preparando el reproductor...'
            });

            const result = await enqueueTrack(
                interaction.guild,
                voiceChannel,
                interaction.channel,
                search,
                interaction.user
            );

            await publishMusicPanel(
                result.state,
                interaction.channel
            );

            const response = result.started
                ? `🎶 **Reproduciendo:** [${result.track.title}](${result.track.url}) · ${result.track.duration}`
                : `📥 **Añadida a la cola (#${result.position}):** [${result.track.title}](${result.track.url}) · ${result.track.duration}`;

            await interaction.editReply({
                content: response
            });

        } catch (error) {
            console.error('[PSQ Music] Error en /play:', error);

            const content = `❌ ${error.message || 'Ocurrió un error al buscar la canción.'}`;

            if (interaction.deferred || interaction.replied) {
                await interaction.editReply({
                    content
                }).catch(() => {});
            } else {
                await interaction.reply({
                    content,
                    ephemeral: true
                }).catch(() => {});
            }
        }
    }
};
