import "dotenv/config";
import { createBot, type Translator } from "./bot.js";
import { GoogleTranslateTranslator } from "./google-translator.js";
import { UserPrefsStore } from "./storage.js";
import { GeminiTranslator } from "./translator.js";

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value || value.startsWith("your_")) {
    throw new Error(`Missing or placeholder environment variable: ${name}`);
  }
  return value;
}

function getOptionalValidKey(name: string): string | null {
  const value = process.env[name]?.trim();
  if (!value || value.startsWith("your_")) {
    return null;
  }
  return value;
}

async function main(): Promise<void> {
  const botToken = requireEnv("BOT_TOKEN");
  const provider = process.env.TRANSLATOR_PROVIDER?.trim().toLowerCase();
  const geminiApiKey = getOptionalValidKey("GEMINI_API_KEY");
  const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const prefsFile = process.env.PREFS_FILE?.trim() || "./data/user-prefs.json";

  const prefsStore = new UserPrefsStore(prefsFile);
  await prefsStore.init();

  let translator: Translator;
  let engineLabel: string;

  if (provider !== "google" && geminiApiKey) {
    translator = new GeminiTranslator({
      apiKey: geminiApiKey,
      model: geminiModel,
    });
    engineLabel = `Gemini (${geminiModel})`;
  } else {
    translator = new GoogleTranslateTranslator();
    engineLabel = "Google Translate (no API key required)";
  }

  const bot = createBot(botToken, translator, prefsStore);

  const shutdown = () => {
    console.log("Stopping bot...");
    bot.stop();
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  console.log(`Starting Tarjima bot using ${engineLabel}...`);
  await bot.start({
    onStart: (botInfo) => {
      console.log(`Bot @${botInfo.username} is running.`);
    },
  });
}

main().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exitCode = 1;
});
