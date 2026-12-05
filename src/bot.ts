import { Bot, Context, InlineKeyboard } from "grammy";
import { UserPrefsStore } from "./storage.js";
import {
  hasNoTranslatableLetters,
  parseLanguageCommandArg,
  splitTelegramMessage,
} from "./utils.js";

export interface Translator {
  translate(text: string, defaultTargetLanguage?: string | null): Promise<string>;
}

const QUICK_LANGUAGES: Array<{ label: string; value: string | null }> = [
  { label: "Auto (UZ ⇄ EN)", value: null },
  { label: "English", value: "English" },
  { label: "O'zbek (Lotin)", value: "Uzbek (Latin script)" },
  { label: "Русский", value: "Russian" },
  { label: "Türkçe", value: "Turkish" },
  { label: "Deutsch", value: "German" },
  { label: "العربية", value: "Arabic" },
];

function buildLanguageKeyboard(): InlineKeyboard {
  const kb = new InlineKeyboard();
  QUICK_LANGUAGES.forEach((item, idx) => {
    const payload = item.value === null ? "setlang:auto" : `setlang:${item.value}`;
    kb.text(item.label, payload);
    if (idx === 0 || idx % 2 === 0) {
      kb.row();
    }
  });
  return kb;
}

function formatCurrentMode(targetLang: string | null): string {
  if (!targetLang) {
    return "Auto (Uzbek → English, any other language → Uzbek Latin)";
  }
  return targetLang;
}

const HELP_TEXT = [
  "Send any text and I will translate it immediately.",
  "",
  "Default language rules:",
  "• Uzbek text → English",
  "• Any other language → Uzbek (Latin script)",
  "",
  "Override target language:",
  "• Prefix your message, e.g. `to English: ...` or `ruscha: ...`",
  "• Set a persistent target language: `/to Russian` or `/lang German`",
  "• Reset to automatic mode: `/to auto`",
  "• One-shot command translation: `/to fr` followed by a new line and your text",
].join("\n");

export function createBot(
  token: string,
  translator: Translator,
  prefsStore: UserPrefsStore,
): Bot {
  const bot = new Bot(token);

  bot.command("start", async (ctx) => {
    const userId = ctx.from?.id ?? ctx.chat.id;
    const current = await prefsStore.getTargetLanguage(userId);
    await ctx.reply(
      `Welcome! I am a translation bot.\n\nCurrent mode: ${formatCurrentMode(current)}\n\n${HELP_TEXT}`,
    );
  });

  bot.command("help", async (ctx) => {
    const userId = ctx.from?.id ?? ctx.chat.id;
    const current = await prefsStore.getTargetLanguage(userId);
    await ctx.reply(
      `Current mode: ${formatCurrentMode(current)}\n\n${HELP_TEXT}`,
    );
  });

  const handleLangCommand = async (ctx: Context) => {
    const userId = ctx.from?.id ?? ctx.chat?.id;
    if (userId === undefined) return;
    const rawMatch = typeof ctx.match === "string" ? ctx.match : "";

    // Support one-shot multiline usage: `/to de\nSalom dunyo`
    const newlineIdx = rawMatch.indexOf("\n");
    if (newlineIdx !== -1) {
      const targetLang = rawMatch.slice(0, newlineIdx).trim();
      const body = rawMatch.slice(newlineIdx + 1);
      if (targetLang && body.trim().length > 0) {
        await translateAndReply(ctx, body, targetLang);
        return;
      }
    }

    const parsed = parseLanguageCommandArg(rawMatch);

    if (parsed.action === "show") {
      const current = await prefsStore.getTargetLanguage(userId);
      await ctx.reply(
        `Current target language: ${formatCurrentMode(current)}\n\nChoose a preset below or send /to <language> (e.g. /to Spanish, /to auto):`,
        { reply_markup: buildLanguageKeyboard() },
      );
      return;
    }

    if (parsed.action === "reset") {
      await prefsStore.setTargetLanguage(userId, null);
      await ctx.reply(
        "Target language reset to Auto (Uzbek → English, any other language → Uzbek Latin).",
      );
      return;
    }

    await prefsStore.setTargetLanguage(userId, parsed.language);
    await ctx.reply(`Default target language set to: ${parsed.language}`);
  };

  bot.command("to", handleLangCommand);
  bot.command("lang", handleLangCommand);

  bot.callbackQuery(/^setlang:(.+)$/, async (ctx) => {
    const userId = ctx.from.id;
    const selected = ctx.match[1];
    if (selected === "auto") {
      await prefsStore.setTargetLanguage(userId, null);
      await ctx.answerCallbackQuery({ text: "Mode: Auto" });
      await ctx.editMessageText(
        "Current target language: Auto (Uzbek → English, any other language → Uzbek Latin)",
        { reply_markup: buildLanguageKeyboard() },
      );
      return;
    }

    await prefsStore.setTargetLanguage(userId, selected);
    await ctx.answerCallbackQuery({ text: `Set to ${selected}` });
    await ctx.editMessageText(`Current target language: ${selected}`, {
      reply_markup: buildLanguageKeyboard(),
    });
  });

  async function translateAndReply(
    ctx: Context,
    text: string,
    overrideTargetLanguage?: string | null,
  ): Promise<void> {
    if (hasNoTranslatableLetters(text)) {
      const chunks = splitTelegramMessage(text);
      for (const chunk of chunks) {
        await ctx.reply(chunk, {
          link_preview_options: { is_disabled: true },
        });
      }
      return;
    }

    const userId = ctx.from?.id ?? ctx.chat?.id;
    const defaultTargetLanguage =
      overrideTargetLanguage !== undefined
        ? overrideTargetLanguage
        : userId !== undefined
          ? await prefsStore.getTargetLanguage(userId)
          : null;

    await ctx.replyWithChatAction("typing");

    const translated = await translator.translate(text, defaultTargetLanguage);
    const output = translated.length > 0 ? translated : text;
    const chunks = splitTelegramMessage(output);

    for (const chunk of chunks) {
      await ctx.reply(chunk, {
        link_preview_options: { is_disabled: true },
      });
    }
  }

  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text;
    // Ignore unknown slash commands so we don't translate e.g. `/unknown` accidentally
    if (text.startsWith("/")) {
      await ctx.reply("Unknown command. Use /help or send text to translate.");
      return;
    }
    await translateAndReply(ctx, text);
  });

  bot.on("message:caption", async (ctx) => {
    const caption = ctx.message.caption;
    if (!caption) return;
    await translateAndReply(ctx, caption);
  });

  bot.catch((err) => {
    console.error("Bot error while processing update:", err.error);
    err.ctx
      .reply("Translation failed temporarily. Please try again.")
      .catch((replyErr) => {
        console.error("Failed to send error reply:", replyErr);
      });
  });

  return bot;
}
