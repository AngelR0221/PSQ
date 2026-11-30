
import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import {
    getWords
} from '../../utils/wordStore.js';

export default {
    public: true,

    data: new SlashCommandBuilder()
        .setName('palabraspsq')
        .setDescription('Muestra todas las palabras registradas en PSQ.'),

    async execute(interaction) {
        await interaction.deferReply({
            ephemeral: true
        });

        try {
            const words = getWords(interaction.guild.id);

            if (words.length === 0) {
                return interaction.editReply({
                    content: '📚 Todavía no hay palabras registradas en PSQ.'
                });
            }

            const pages = [];
            let currentPage = [];

            for (let i = 0; i < words.length; i++) {
                const entry = words[i];

                // Compatibilidad con registros anteriores.
                const saidById = entry.saidById || entry.userId;

                const line =
                    `**${i + 1}.** ${entry.word}\n` +
                    `🗣️ Dicho por: ${saidById ? `<@${saidById}>` : 'No especificado'}\n` +
                    `📝 Registrado por: ${entry.registeredById ? `<@${entry.registeredById}>` : 'Registro anterior'}`;

                const currentLength = currentPage.join('\n\n').length;

                if (
                    currentLength + line.length > 3800 &&
                    currentPage.length > 0
                ) {
                    pages.push(currentPage.join('\n\n'));
                    currentPage = [];
                }

                currentPage.push(line);
            }

            if (currentPage.length > 0) {
                pages.push(currentPage.join('\n\n'));
            }

            for (let i = 0; i < pages.length; i++) {
                const embed = new EmbedBuilder()
                    .setColor('#5865F2')
                    .setTitle('📚 Diccionario de palabras PSQ')
                    .setDescription(pages[i])
                    .setFooter({
                        text: `Total: ${words.length} registros • Página ${i + 1}/${pages.length}`
                    });

                if (i === 0) {
                    await interaction.editReply({
                        embeds: [embed]
                    });
                } else {
                    await interaction.followUp({
                        embeds: [embed],
                        ephemeral: true
                    });
                }
            }

        } catch (error) {
            console.error('[PSQ] Error consultando palabras:', error);

            await interaction.editReply({
                content: '❌ Ocurrió un error al consultar las palabras registradas.'
            }).catch(() => {});
        }
    }
};
