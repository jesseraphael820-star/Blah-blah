/*
 * CipherForge Discord Bot
 * -----------------------
 * Slash command /obfuscar que obfusca JavaScript usando o motor engine.js.
 *
 * Como rodar:
 *   1. npm install
 *   2. export DISCORD_TOKEN="seu-token-do-bot"      (no Windows: set DISCORD_TOKEN=...)
 *      (opcional) export GUILD_ID="id-do-servidor"  -> registra o comando na hora nesse
 *      servidor; sem ele, o comando é global (pode levar até 1h para aparecer).
 *   3. node index.js
 *
 * O bot precisa do escopo "applications.commands" e "bot" ao ser convidado.
 * Nenhum intent privilegiado é necessário (usa só Guilds).
 */
'use strict';

const {
  Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes,
  ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder,
  AttachmentBuilder, EmbedBuilder, MessageFlags
} = require('discord.js');

const { obfuscate } = require('./engine.js');

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID || '';
if (!TOKEN) {
  console.error('Faltando DISCORD_TOKEN. Defina a variável de ambiente e rode de novo.');
  process.exit(1);
}

const MAX_INPUT_BYTES = 1024 * 1024; // 1 MB

const PRESETS = {
  light: { strings: true, rotate: false, members: false, numbers: true, selfDefend: false, deadCode: false },
  balanced: { strings: true, rotate: true, members: true, numbers: true, selfDefend: true, deadCode: true },
  aggressive: { strings: true, rotate: true, members: true, numbers: true, selfDefend: true, deadCode: true },
  maximum: { strings: true, rotate: true, members: true, numbers: true, selfDefend: true, deadCode: true }
};

function buildOptions(preset, debug, disableConsole, domain) {
  const base = Object.assign({}, PRESETS[preset] || PRESETS.balanced);
  // aggressive/maximum ligam proteções de runtime
  if (preset === 'aggressive' || preset === 'maximum') base.debugProtect = true;
  if (preset === 'maximum') base.consoleDisable = true;
  if (debug === true) base.debugProtect = true;
  if (debug === false) base.debugProtect = false;
  if (disableConsole === true) base.consoleDisable = true;
  if (disableConsole === false) base.consoleDisable = false;
  base.domainLock = domain || '';
  return base;
}

function statsEmbed(stats, preset) {
  const overhead = stats.inputBytes ? Math.round((stats.outputBytes / stats.inputBytes) * 100) : 0;
  return new EmbedBuilder()
    .setColor(0x2dd4bf)
    .setTitle('CipherForge — código obfuscado')
    .addFields(
      { name: 'Preset', value: '`' + preset + '`', inline: true },
      { name: 'Entrada', value: stats.inputBytes + ' B', inline: true },
      { name: 'Saída', value: stats.outputBytes + ' B (' + overhead + '%)', inline: true },
      { name: 'Strings cifradas', value: String(stats.stringsEncrypted), inline: true },
      { name: 'Array', value: String(stats.arraySize) + ' entradas', inline: true },
      { name: 'Membros convertidos', value: String(stats.membersConverted), inline: true }
    )
    .setFooter({ text: 'O arquivo output.obf.js está anexado acima.' });
}

async function deliver(interaction, code, opts, preset) {
  const result = obfuscate(code, opts);
  const file = new AttachmentBuilder(Buffer.from(result.code, 'utf8'), { name: 'output.obf.js' });
  await interaction.editReply({
    content: '✅ Pronto.',
    embeds: [statsEmbed(result.stats, preset)],
    files: [file]
  });
}

// ---- command definition ----
const command = new SlashCommandBuilder()
  .setName('obfuscar')
  .setDescription('Obfusca um trecho de JavaScript (RC4 + array rotativo + self-defending).')
  .addStringOption(o => o.setName('preset').setDescription('Nível de proteção')
    .addChoices(
      { name: 'light', value: 'light' },
      { name: 'balanced', value: 'balanced' },
      { name: 'aggressive', value: 'aggressive' },
      { name: 'maximum', value: 'maximum' }
    ))
  .addAttachmentOption(o => o.setName('arquivo').setDescription('Um arquivo .js para obfuscar (até 1 MB)'))
  .addBooleanOption(o => o.setName('debug').setDescription('Forçar debug protection on/off'))
  .addBooleanOption(o => o.setName('console').setDescription('Forçar disable console on/off'))
  .addStringOption(o => o.setName('dominio').setDescription('Domain lock: hostnames separados por vírgula'));

function readCommandOpts(interaction) {
  return {
    preset: interaction.options.getString('preset') || 'balanced',
    debug: interaction.options.getBoolean('debug'),
    console: interaction.options.getBoolean('console'),
    domain: interaction.options.getString('dominio') || ''
  };
}

// opções codificadas no customId do modal (preset/debug/console/domínio)
function encodeState(s) {
  try {
    const raw = JSON.stringify({ p: s.preset, d: s.debug, c: s.console, m: s.domain });
    const b = Buffer.from(raw, 'utf8').toString('base64');
    return 'obf:' + b;
  } catch (e) { return 'obf:'; }
}
function decodeState(customId) {
  try {
    const b = customId.slice('obf:'.length);
    const raw = Buffer.from(b, 'base64').toString('utf8');
    const o = JSON.parse(raw);
    return { preset: o.p || 'balanced', debug: o.d, console: o.c, domain: o.m || '' };
  } catch (e) { return { preset: 'balanced', debug: null, console: null, domain: '' }; }
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', async () => {
  console.log('Logado como ' + client.user.tag);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    if (GUILD_ID) {
      await rest.put(Routes.applicationGuildCommands(client.user.id, GUILD_ID), { body: [command.toJSON()] });
      console.log('Comando registrado no servidor ' + GUILD_ID + ' (instantâneo).');
    } else {
      await rest.put(Routes.applicationCommands(client.user.id), { body: [command.toJSON()] });
      console.log('Comando global registrado (pode levar até 1h para propagar).');
    }
  } catch (e) {
    console.error('Falha ao registrar comando:', e);
  }
});

client.on('interactionCreate', async (interaction) => {
  try {
    // ---- slash command ----
    if (interaction.isChatInputCommand() && interaction.commandName === 'obfuscar') {
      const st = readCommandOpts(interaction);
      const attachment = interaction.options.getAttachment('arquivo');

      if (attachment) {
        await interaction.deferReply();
        if (attachment.size > MAX_INPUT_BYTES) {
          await interaction.editReply('❌ Arquivo acima de 1 MB.');
          return;
        }
        const res = await fetch(attachment.url);
        const code = await res.text();
        if (!code.trim()) { await interaction.editReply('❌ Arquivo vazio.'); return; }
        const opts = buildOptions(st.preset, st.debug, st.console, st.domain);
        await deliver(interaction, code, opts, st.preset);
        return;
      }

      // sem arquivo -> modal para colar o código
      const state = encodeState(st);
      const input = new TextInputBuilder()
        .setCustomId('code')
        .setLabel('Cole o JavaScript (até 4000 caracteres)')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true)
        .setMaxLength(4000);
      const modal = new ModalBuilder()
        .setCustomId(state.length <= 100 ? state : 'obf:')
        .setTitle('CipherForge — obfuscar (' + st.preset + ')')
        .addComponents(new ActionRowBuilder().addComponents(input));
      await interaction.showModal(modal);
      return;
    }

    // ---- modal submit ----
    if (interaction.isModalSubmit() && interaction.customId.startsWith('obf:')) {
      await interaction.deferReply();
      const st = decodeState(interaction.customId);
      const code = interaction.fields.getTextInputValue('code');
      if (!code.trim()) { await interaction.editReply('❌ Nada para obfuscar.'); return; }
      const opts = buildOptions(st.preset, st.debug, st.console, st.domain);
      await deliver(interaction, code, opts, st.preset);
      return;
    }
  } catch (e) {
    console.error('Erro na interação:', e);
    const msg = '❌ Erro ao obfuscar: ' + (e && e.message ? e.message : 'desconhecido');
    try {
      if (interaction.deferred || interaction.replied) await interaction.editReply(msg);
      else if (interaction.isRepliable()) await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral });
    } catch (_) { /* noop */ }
  }
});

client.login(TOKEN);
