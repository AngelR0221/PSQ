
import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder
} from 'discord.js';

import {
    getMusicAccess,
    getMusicState,
    pauseMusic,
    resumeMusic,
    skipMusic,
    setMusicVolume,
    leaveMusic,
    setMusicPanelUpdater
} from './musicManager.js';

function createPayload(state) {
    const track = state.current;
    const paused = state.player.state.status === 'paused';

    const status = !track
        ? 'En espera'
        : paused
            ? 'En pausa'
            : state.player.state.status === 'playing'
                ? 'Reproduciendo'
                : 'Preparando audio';

    const embed = new EmbedBuilder()
        .setColor(track ? 0x5865F2 : 0x747F8D)
        .setAuthor({ name: 'PSQ MUSIC PLAYER' })
        .setDescription(
            track
                ? `### [${track.title}](${track.url})\n**Duración:** ${track.duration}\n**Solicitada por:** <@${track.requesterId}>`
                : 'No hay ninguna canción reproduciéndose ahora mismo.'
        )
        .addFields(
            { name: 'Estado', value: status, inline: true },
            {
                name: 'Volumen',
                value: `${Math.round(state.volume * 100)}%`,
                inline: true
            },
            {
                name: 'En cola',
                value: `${state.queue.length} canción(es)`,
                inline: true
            }
        )
        .setFooter({
            text: 'Los controles requieren estar en el mismo canal de voz que PSQ.'
        })
        .setTimestamp();

    if (track?.thumbnail) {
        embed.setThumbnail(track.thumbnail);
    }

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('psq_music:toggle')
            .setLabel(paused ? 'Reanudar' : 'Pausar')
            .setEmoji(paused ? '▶️' : '⏸️')
            .setStyle(ButtonStyle.Primary)
            .setDisabled(!track),

        new ButtonBuilder()
            .setCustomId('psq_music:skip')
            .setLabel('Siguiente')
            .setEmoji('⏭️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(!track),

        new ButtonBuilder()
            .setCustomId('psq_music:queue')
            .setLabel('Cola')
            .setEmoji('📃')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('psq_music:stop')
            .setLabel('Detener')
            .setEmoji('⏹️')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(!track && state.queue.length === 0)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('psq_music:volume_down')
            .setLabel('− Volumen')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('psq_music:volume_up')
            .setLabel('+ Volumen')
            .setStyle(ButtonStyle.Secondary)
    );

    return {
        embeds: [embed],
        components: [row1, row2]
    };
}

export async function updateMusicPanel(state) {
    if (!state?.panelChannel) return;

    // Serializa las actualizaciones para evitar mensajes duplicados.
    const previous = state.panelUpdatePromise || Promise.resolve();

    state.panelUpdatePromise = previous
        .catch(() => {})
        .then(async () => {
            if (!state.panelChannel) return;

            const payload = createPayload(state);

            if (state.panelMessage) {
                try {
                    await state.panelMessage.edit(payload);
                    return;
                } catch {
                    state.panelMessage = null;
                }
            }

            const message = await state.panelChannel
                .send(payload)
                .catch(error => {
                    console.error(
                        '[PSQ Music] Error enviando panel:',
                        error
                    );
                    return null;
                });

            if (message) {
                state.panelMessage = message;
            }
        });

    return state.panelUpdatePromise;
}

export async function publishMusicPanel(state, channel) {
    state.panelChannel = channel;
    state.textChannel = channel;

    await updateMusicPanel(state);
}

async function respond(interaction, content) {
    try {
        if (interaction.deferred || interaction.replied) {
            await interaction.editReply({ content });
        } else {
            await interaction.reply({
                content,
                ephemeral: true
            });
        }
    } catch (error) {
        console.error(
            '[PSQ Music] Error respondiendo interacción:',
            error
        );
    }
}

export async function handleMusicButton(interaction) {
    if (
        !interaction.isButton() ||
        !interaction.customId.startsWith('psq_music:')
    ) {
        return false;
    }

    // Discord recibe la respuesta inicial inmediatamente.
    try {
        await interaction.deferReply({ ephemeral: true });
    } catch (error) {
        console.error(
            '[PSQ Music] No se pudo reconocer el botón:',
            error
        );
        return true;
    }

    const action = interaction.customId.split(':')[1];

    try {
        // La cola puede consultarse sin comprobar el canal de voz.
        if (action === 'queue') {
            const state = getMusicState(interaction.guildId);

            const list = state?.queue?.slice(0, 15) || [];

            const content = list.length
                ? `📃 **Próximas canciones:**\n${list
                    .map((track, index) =>
                        `**${index + 1}.** [${track.title}](${track.url}) · ${track.duration}`
                    )
                    .join('\n')}`
                : '📃 No hay canciones pendientes en la cola.';

            await respond(interaction, content);
            return true;
        }

        const validActions = [
            'toggle',
            'skip',
            'volume_down',
            'volume_up',
            'stop'
        ];

        if (!validActions.includes(action)) {
            await respond(interaction, '❌ Control no reconocido.');
            return true;
        }

        const access = await getMusicAccess(interaction);

        if (access.error) {
            await respond(interaction, `⛔ ${access.error}`);
            return true;
        }

        const { state } = access;

        let response = 'Control actualizado.';

        switch (action) {
            case 'toggle': {
                if (state.player.state.status === 'paused') {
                    const resumed = resumeMusic(state);

                    response = resumed
                        ? '▶️ Música reanudada.'
                        : '❌ No se pudo reanudar la música.';
                } else {
                    response = pauseMusic(state)
                        ? '⏸️ Música pausada.'
                        : '❌ No se pudo pausar.';
                }

                break;
            }

            case 'skip': {
                response = skipMusic(state)
                    ? '⏭️ Pasando a la siguiente canción.'
                    : '❌ No hay canción para saltar.';

                break;
            }

            case 'volume_down': {
                const volume = setMusicVolume(
                    state,
                    Math.round(state.volume * 100) - 10
                );

                response = `🔉 Volumen: ${volume}%.`;
                break;
            }

            case 'volume_up': {
                const volume = setMusicVolume(
                    state,
                    Math.round(state.volume * 100) + 10
                );

                response = `🔊 Volumen: ${volume}%.`;
                break;
            }

            case 'stop': {
                leaveMusic(interaction.guildId);

                response = '⏹️ Reproducción detenida y PSQ desconectado.';
                break;
            }
        }

        await respond(interaction, response);

        return true;

    } catch (error) {
        console.error(
            '[PSQ Music] Error procesando botón:',
            error
        );

        await respond(
            interaction,
            '❌ Ocurrió un error al ejecutar este control.'
        );

        return true;
    }
}

setMusicPanelUpdater(updateMusicPanel);
