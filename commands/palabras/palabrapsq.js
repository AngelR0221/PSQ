
import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import {
    addWord,
    removeWord
} from '../../utils/wordStore.js';

const WORD_CHANNEL_ID = '1139678386999013568';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('palabrapsq')
        .setDescription('Registra una palabra o frase dicha por un miembro.')
        .addStringOption(option =>
            option
                .setName('palabra')
                .setDescription('Palabra o frase que dijo la persona.')
                .setRequired(true)
                .setMaxLength(200)
        )
        .addUserOption(option =>
            option
                .setName('persona')
                .setDescription('Persona que dijo la palabra o frase.')
                .setRequired(true)
        ),

    async execute(interaction) {
        const word = interaction.options
            .getString('palabra')
            .trim();

        const person = interaction.options.getUser('persona');

        if (!word || word.length > 200) {
            return interaction.reply({
                content: '❌ La palabra o frase debe tener entre 1 y 200 caracteres.',
                ephemeral: true
            });
        }

        const channel = await interaction.client.channels.fetch(
            WORD_CHANNEL_ID
        ).catch(() => null);

        if (
            !channel ||
            !channel.isTextBased() ||
            !channel.guild ||
            channel.guild.id !== interaction.guild.id ||
            typeof channel.send !== 'function'
        ) {
            return interaction.reply({
                content: '❌ No se pudo encontrar el canal de palabras configurado.',
                ephemeral: true
            });
        }

        const result = addWord(
            interaction.guild.id,
            word,
            person.id,
            interaction.user.id
        );

        if (!result.success && result.reason === 'duplicate') {
            return interaction.reply({
                content: `⚠️ La frase **${word}** ya está registrada.`,
                ephemeral: true
            });
        }

        try {
            const embed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle('📖 Nueva palabra registrada')
                .setDescription(`**${result.entry.word}**`)
                .addFields(
                    {
                        name: '🗣️ Dicho por',
                        value: `<@${person.id}>`,
                        inline: true
                    },
                    {
                        name: '📝 Registrado por',
                        value: `<@${interaction.user.id}>`,
                        inline: true
                    }
                )
                .setFooter({
                    text: `PSQ • Registro #${result.total}`
                })
                .setTimestamp();

            await channel.send({
                embeds: [embed]
            });

            await interaction.reply({
                content:
                    `✅ Se registró correctamente la frase **${word}**.\n` +
                    `🗣️ Persona: ${person}\n` +
                    `📚 Total de registros: **${result.total}**.`,
                ephemeral: true
            });

        } catch (error) {
            removeWord(
                interaction.guild.id,
                result.entry.createdAt
            );

            console.error('[PSQ] Error publicando palabra:', error);

            await interaction.reply({
                content: '❌ No pude publicar la palabra. Revisa los permisos del bot en el canal.',
                ephemeral: true
            }).catch(() => {});
        }
    }
};
