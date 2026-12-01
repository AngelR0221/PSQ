
import {
    AudioPlayerStatus,
    NoSubscriberBehavior,
    StreamType,
    VoiceConnectionStatus,
    createAudioPlayer,
    createAudioResource,
    entersState,
    joinVoiceChannel
} from '@discordjs/voice';

import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const musicQueues = new Map();
const trackCache = new Map();
const pendingSearches = new Map();

const CACHE_DURATION = 10 * 60 * 1000;
const MAX_CACHE_SIZE = 100;
const STREAM_URL_MAX_AGE = 90 * 1000;

const YTDLP_PATH = process.env.YTDLP_PATH || 'yt-dlp';
const FFMPEG_PATH = process.env.FFMPEG_PATH || 'ffmpeg';

let panelUpdater = null;

export function setMusicPanelUpdater(fn) {
    panelUpdater = typeof fn === 'function' ? fn : null;
}

function refreshPanel(state) {
    if (state && panelUpdater) {
        Promise.resolve(panelUpdater(state)).catch(error =>
            console.error('[PSQ Music] Error actualizando panel:', error)
        );
    }
}

function formatDuration(seconds) {
    if (!Number.isFinite(seconds)) return 'Desconocida';

    const total = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;

    return hours
        ? `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : `${minutes}:${String(secs).padStart(2, '0')}`;
}

function validateYouTubeUrl(raw) {
    let url;

    try {
        url = new URL(raw);
    } catch {
        throw new Error('El enlace no es una URL válida.');
    }

    const hosts = [
        'youtube.com',
        'www.youtube.com',
        'm.youtube.com',
        'music.youtube.com',
        'youtu.be',
        'www.youtu.be'
    ];

    if (!hosts.includes(url.hostname.toLowerCase())) {
        throw new Error('Por ahora solo acepto enlaces de YouTube.');
    }

    if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('El enlace debe utilizar HTTP o HTTPS.');
    }

    return url.toString();
}

function getSearchTarget(input) {
    const value = input.trim();

    if (!value) {
        throw new Error('Escribe el nombre de una canción o pega un enlace.');
    }

    if (value.length > 200) {
        throw new Error('La búsqueda es demasiado larga. Intenta con un nombre más corto.');
    }

    if (/^(https?:\/\/|www\.)/i.test(value)) {
        return validateYouTubeUrl(
            value.startsWith('www.') ? `https://${value}` : value
        );
    }

    return `ytsearch1:${value}`;
}

function cleanExpiredCache() {
    const now = Date.now();

    for (const [key, item] of trackCache) {
        if (now - item.timestamp > CACHE_DURATION) {
            trackCache.delete(key);
        }
    }
}

async function searchTrack(target) {
    const searching = target.startsWith('ytsearch1:');

    const args = [
        '--no-warnings',
        '--no-progress',
        '--no-playlist',
        '--skip-download',
        '--dump-single-json',
        '--socket-timeout', '12',
        '--retries', '1',
        '--extractor-retries', '1'
    ];

    if (searching) args.push('--flat-playlist');

    args.push(target);

    let stdout;

    try {
        ({ stdout } = await execFileAsync(YTDLP_PATH, args, {
            windowsHide: true,
            maxBuffer: 20 * 1024 * 1024,
            timeout: 30000
        }));
    } catch (error) {
        console.error('[PSQ Music] Error buscando:', error.stderr || error.message);

        throw new Error(
            searching
                ? 'No pude encontrar esa canción en YouTube. Intenta con otro nombre.'
                : 'No pude obtener la información del video. Comprueba el enlace.'
        );
    }

    let info;

    try {
        info = JSON.parse(stdout);
    } catch {
        throw new Error('YouTube no devolvió información válida.');
    }

    if (Array.isArray(info.entries)) {
        info = info.entries.find(entry => entry?.id) || null;
    }

    if (!info) {
        throw new Error('No encontré una canción disponible para reproducir.');
    }

    const url = info.webpage_url || info.original_url ||
        (info.id ? `https://www.youtube.com/watch?v=${info.id}` : null);

    if (!url) {
        throw new Error('No pude obtener el enlace del video.');
    }

    if (info.is_live) {
        throw new Error('Por ahora no puedo reproducir transmisiones en directo.');
    }

    return {
        url,
        title: info.title || 'Audio sin título',
        duration: formatDuration(Number(info.duration)),
        durationSeconds: Number(info.duration) || 0,
        thumbnail: info.thumbnail || info.thumbnails?.at(-1)?.url || null
    };
}

async function getTrackInfo(input, requester) {
    const target = getSearchTarget(input);
    const key = target.toLowerCase();

    cleanExpiredCache();

    let track = trackCache.get(key)?.track;

    if (!track) {
        let promise = pendingSearches.get(key);

        if (!promise) {
            promise = searchTrack(target);
            pendingSearches.set(key, promise);

            promise.finally(() => {
                if (pendingSearches.get(key) === promise) {
                    pendingSearches.delete(key);
                }
            }).catch(() => {});
        }

        track = await promise;

        trackCache.set(key, {
            track,
            timestamp: Date.now()
        });

        if (trackCache.size > MAX_CACHE_SIZE) {
            trackCache.delete(trackCache.keys().next().value);
        }
    }

    return {
        ...track,
        requester: requester.tag || requester.username || 'Usuario',
        requesterId: requester.id,
        streamUrl: null,
        streamUrlAt: 0,
        streamPromise: null
    };
}

function killProcess(child) {
    if (!child) return;

    try {
        if (child.exitCode === null && !child.killed) {
            child.kill();
        }
    } catch {}
}

function cleanupProcesses(state) {
    killProcess(state.ytdlpProcess);
    killProcess(state.ffmpegProcess);

    state.ytdlpProcess = null;
    state.ffmpegProcess = null;
    state.resource = null;
}

function sendPlaybackError(state, message) {
    if (state.textChannel?.send) {
        state.textChannel.send({
            content: `⚠️ ${message}`
        }).catch(() => {});
    }
}

function finishCurrentTrack(state) {
    if (!state || state.closing || state.advancing || !state.current) {
        return;
    }

    state.advancing = true;

    // Invalida cualquier preparación de audio que siga pendiente.
    state.playToken++;

    cleanupProcesses(state);

    state.current = null;
    state.preparing = false;

    refreshPanel(state);

    setImmediate(() => {
        if (state.closing) return;

        state.advancing = false;
        playNext(state);
    });
}

// Obtiene una URL directa de audio para que FFmpeg no tenga que
// esperar a que yt-dlp descargue y transmita el audio de nuevo.
async function prepareTrack(track) {
    if (
        track.streamUrl &&
        Date.now() - track.streamUrlAt < STREAM_URL_MAX_AGE
    ) {
        return track.streamUrl;
    }

    if (track.streamPromise) {
        return track.streamPromise;
    }

    track.streamPromise = (async () => {
        const { stdout } = await execFileAsync(YTDLP_PATH, [
            '--no-warnings',
            '--no-progress',
            '--no-playlist',
            '--get-url',
            '--format', 'bestaudio/best',
            '--socket-timeout', '12',
            '--retries', '1',
            '--extractor-retries', '1',
            '--force-ipv4',
            '--',
            track.url
        ], {
            windowsHide: true,
            maxBuffer: 1024 * 1024,
            timeout: 25000
        });

        const streamUrl = stdout
            .trim()
            .split(/\r?\n/)
            .filter(Boolean)
            .at(-1);

        if (!streamUrl || !/^https?:\/\//i.test(streamUrl)) {
            throw new Error('No se pudo obtener la URL directa del audio.');
        }

        track.streamUrl = streamUrl;
        track.streamUrlAt = Date.now();

        return streamUrl;
    })();

    try {
        return await track.streamPromise;
    } finally {
        track.streamPromise = null;
    }
}

// Prepara la próxima canción mientras se reproduce la actual.
function prefetchNextTrack(state) {
    if (state.closing || !state.queue.length) return;

    const nextTrack = state.queue[0];

    prepareTrack(nextTrack).catch(error => {
        console.error(
            '[PSQ Music] No se pudo anticipar la siguiente canción:',
            error.message
        );
    });
}

function startDirectPlayback(state, track, streamUrl) {
    const ffmpeg = spawn(FFMPEG_PATH, [
        '-hide_banner',
        '-loglevel', 'error',
        '-nostdin',
        '-reconnect', '1',
        '-reconnect_streamed', '1',
        '-reconnect_delay_max', '5',
        '-rw_timeout', '15000000',
        '-probesize', '32',
        '-analyzeduration', '0',
        '-i', streamUrl,
        '-vn',
        '-sn',
        '-dn',
        '-f', 's16le',
        '-ar', '48000',
        '-ac', '2',
        'pipe:1'
    ], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
    });

    state.ffmpegProcess = ffmpeg;

    ffmpeg.stderr.on('data', data => {
        state.lastFfmpegError = data.toString().slice(-1500);
    });

    ffmpeg.once('error', error => {
        if (state.current !== track || state.closing) return;

        console.error('[PSQ Music] FFmpeg:', error);

        sendPlaybackError(
            state,
            'No pude iniciar FFmpeg. Comprueba su instalación y configuración.'
        );

        if (state.player.state.status !== AudioPlayerStatus.Idle) {
            state.player.stop(true);
        } else {
            finishCurrentTrack(state);
        }
    });

    const resource = createAudioResource(ffmpeg.stdout, {
        inputType: StreamType.Raw,
        inlineVolume: true,
        metadata: track
    });

    resource.volume.setVolume(state.volume);

    state.resource = resource;
    state.player.play(resource);
}

function startFallbackPlayback(state, track) {
    const ytdlp = spawn(YTDLP_PATH, [
        '--no-warnings',
        '--no-progress',
        '--no-playlist',
        '--format', 'bestaudio/best',
        '--output', '-',
        '--force-ipv4',
        '--',
        track.url
    ], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
    });

    const ffmpeg = spawn(FFMPEG_PATH, [
        '-hide_banner',
        '-loglevel', 'error',
        '-nostdin',
        '-probesize', '32',
        '-analyzeduration', '0',
        '-i', 'pipe:0',
        '-vn',
        '-f', 's16le',
        '-ar', '48000',
        '-ac', '2',
        'pipe:1'
    ], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
    });

    state.ytdlpProcess = ytdlp;
    state.ffmpegProcess = ffmpeg;

    ytdlp.stderr.on('data', data => {
        state.lastYtdlpError = data.toString().slice(-1500);
    });

    ffmpeg.stderr.on('data', data => {
        state.lastFfmpegError = data.toString().slice(-1500);
    });

    ffmpeg.stdin.on('error', () => {});

    ytdlp.once('error', error => {
        if (state.current !== track || state.closing) return;

        console.error('[PSQ Music] yt-dlp:', error);

        sendPlaybackError(state, 'No pude iniciar yt-dlp.');
        state.player.stop(true);

        if (state.player.state.status === AudioPlayerStatus.Idle) {
            finishCurrentTrack(state);
        }
    });

    ffmpeg.once('error', error => {
        if (state.current !== track || state.closing) return;

        console.error('[PSQ Music] FFmpeg:', error);

        sendPlaybackError(state, 'No pude iniciar FFmpeg.');
        state.player.stop(true);

        if (state.player.state.status === AudioPlayerStatus.Idle) {
            finishCurrentTrack(state);
        }
    });

    ytdlp.stdout.pipe(ffmpeg.stdin);

    const resource = createAudioResource(ffmpeg.stdout, {
        inputType: StreamType.Raw,
        inlineVolume: true,
        metadata: track
    });

    resource.volume.setVolume(state.volume);

    state.resource = resource;
    state.player.play(resource);
}

async function playNext(state) {
    if (
        !state ||
        state.closing ||
        state.current ||
        state.advancing
    ) {
        return;
    }

    const track = state.queue.shift();

    if (!track) {
        refreshPanel(state);
        return;
    }

    state.current = track;
    state.preparing = true;

    const token = ++state.playToken;

    refreshPanel(state);

    // Aprovecha el tiempo de preparación de la canción actual
    // para obtener la URL de la siguiente.
    prefetchNextTrack(state);

    try {
        let streamUrl;

        try {
            streamUrl = await prepareTrack(track);
        } catch (error) {
            console.warn(
                '[PSQ Music] Usando reproducción alternativa:',
                error.message
            );
        }

        // Si el usuario saltó la canción durante la preparación,
        // no debemos iniciar una reproducción antigua.
        if (
            state.closing ||
            state.current !== track ||
            state.playToken !== token
        ) {
            return;
        }

        state.preparing = false;

        if (streamUrl) {
            try {
                startDirectPlayback(state, track, streamUrl);
            } catch (error) {
                console.error(
                    '[PSQ Music] Error con URL directa:',
                    error
                );

                cleanupProcesses(state);
                startFallbackPlayback(state, track);
            }
        } else {
            startFallbackPlayback(state, track);
        }
    } catch (error) {
        if (
            state.closing ||
            state.current !== track ||
            state.playToken !== token
        ) {
            return;
        }

        console.error('[PSQ Music] Error iniciando reproducción:', error);

        sendPlaybackError(
            state,
            `No pude reproducir **${track.title}**. Intentaré continuar con la siguiente canción.`
        );

        finishCurrentTrack(state);
    }
}

async function createGuildQueue(guild, voiceChannel, textChannel) {
    const player = createAudioPlayer({
        behaviors: {
            noSubscriber: NoSubscriberBehavior.Pause
        }
    });

    const connection = joinVoiceChannel({
        channelId: voiceChannel.id,
        guildId: guild.id,
        adapterCreator: guild.voiceAdapterCreator,
        selfDeaf: true
    });

    const state = {
        guildId: guild.id,
        connection,
        player,
        queue: [],
        current: null,
        textChannel,

        volume: 0.5,
        resource: null,

        ytdlpProcess: null,
        ffmpegProcess: null,

        advancing: false,
        preparing: false,
        closing: false,
        playToken: 0,

        panelUpdatePromise: null,
        panelMessage: null,
        panelChannel: null,

        lastYtdlpError: '',
        lastFfmpegError: ''
    };

    player.on(AudioPlayerStatus.Playing, () => {
        refreshPanel(state);
    });

    player.on(AudioPlayerStatus.Paused, () => {
        refreshPanel(state);
    });

    player.on(AudioPlayerStatus.AutoPaused, () => {
        refreshPanel(state);
    });

    player.on(AudioPlayerStatus.Idle, () => {
        if (state.current && !state.closing) {
            finishCurrentTrack(state);
        }
    });

    player.on('error', error => {
        console.error('[PSQ Music] Error del reproductor:', error);

        sendPlaybackError(
            state,
            'La reproducción tuvo un problema. Intentaré continuar con la siguiente canción.'
        );

        if (state.current && !state.closing) {
            if (player.state.status !== AudioPlayerStatus.Idle) {
                player.stop(true);
            } else {
                finishCurrentTrack(state);
            }
        }
    });

    connection.on('error', error => {
        console.error('[PSQ Music] Error de conexión de voz:', error);
    });

    connection.subscribe(player);

    musicQueues.set(guild.id, state);

    try {
        await entersState(
            connection,
            VoiceConnectionStatus.Ready,
            15000
        );
    } catch {
        state.closing = true;

        cleanupProcesses(state);
        connection.destroy();
        musicQueues.delete(guild.id);

        throw new Error(
            'No pude conectarme al canal de voz. Comprueba los permisos del bot.'
        );
    }

    return state;
}

export async function getMemberVoiceChannel(interaction) {
    const member = await interaction.guild.members.fetch(
        interaction.user.id
    );

    return member.voice.channel;
}

export function getMusicState(guildId) {
    return musicQueues.get(guildId) || null;
}

export async function getMusicAccess(interaction) {
    const voiceChannel = await getMemberVoiceChannel(interaction);

    if (!voiceChannel) {
        return {
            error: 'Debes estar conectado a un canal de voz para utilizar este control.'
        };
    }

    const state = getMusicState(interaction.guild.id);

    if (!state) {
        return {
            error: 'No hay ninguna sesión musical activa en este servidor.'
        };
    }

    if (state.connection.joinConfig.channelId !== voiceChannel.id) {
        return {
            error: 'Debes estar en el mismo canal de voz que PSQ para controlar la música.'
        };
    }

    return {
        voiceChannel,
        state
    };
}

export async function enqueueTrack(
    guild,
    voiceChannel,
    textChannel,
    search,
    requester
) {
    let state = getMusicState(guild.id);

    if (state && state.closing) {
        throw new Error('La sesión musical se está cerrando. Inténtalo nuevamente.');
    }

    if (
        state &&
        state.connection.joinConfig.channelId !== voiceChannel.id
    ) {
        throw new Error(
            'PSQ ya está reproduciendo música en otro canal de voz de este servidor.'
        );
    }

    const track = await getTrackInfo(search, requester);

    if (!state) {
        state = await createGuildQueue(
            guild,
            voiceChannel,
            textChannel
        );
    }

    state.textChannel = textChannel;

    const wasPlaying = Boolean(state.current);

    state.queue.push(track);

    const position = state.queue.length + (state.current ? 1 : 0);

    if (
        !state.current &&
        !state.advancing &&
        state.player.state.status === AudioPlayerStatus.Idle
    ) {
        playNext(state);
    } else if (state.current && state.queue.length === 1) {
        prefetchNextTrack(state);
    }

    refreshPanel(state);

    return {
        track,
        position,
        started: !wasPlaying && position === 1,
        state
    };
}

export function pauseMusic(state) {
    return state.player.pause();
}

export function resumeMusic(state) {
    return state.player.unpause();
}

export function skipMusic(state) {
    if (!state?.current || state.closing) {
        return false;
    }

    // Si la canción todavía se está preparando, el reproductor
    // puede estar Idle y no emitir un evento Idle al detenerlo.
    if (state.player.state.status === AudioPlayerStatus.Idle) {
        finishCurrentTrack(state);
        return true;
    }

    return state.player.stop(true);
}

export function stopMusic(state) {
    if (!state || state.closing) return false;

    state.queue.length = 0;

    if (state.current) {
        if (state.player.state.status === AudioPlayerStatus.Idle) {
            finishCurrentTrack(state);
        } else {
            state.player.stop(true);
        }
    } else {
        cleanupProcesses(state);
    }

    refreshPanel(state);

    return true;
}

export function setMusicVolume(state, volume) {
    const normalized = Math.max(0, Math.min(100, volume)) / 100;

    state.volume = normalized;

    if (state.resource?.volume) {
        state.resource.volume.setVolume(normalized);
    }

    refreshPanel(state);

    return Math.round(normalized * 100);
}

export function leaveMusic(guildId) {
    const state = getMusicState(guildId);

    if (!state) return false;

    // Impide que el evento Idle vuelva a iniciar la cola.
    state.closing = true;
    state.playToken++;

    state.queue.length = 0;
    state.current = null;
    state.preparing = false;

    state.player.stop(true);

    cleanupProcesses(state);

    state.connection.destroy();

    musicQueues.delete(guildId);

    if (state.panelMessage) {
        state.panelMessage.edit({
            content: '⏹️ **PSQ Music:** reproducción finalizada.',
            embeds: [],
            components: []
        }).catch(() => {});
    }

    return true;
}
