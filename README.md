# Tarjima Bot

Telegram translation bot powered by **grammY** and **Google Gemini** (`@google/genai`).

## Features

- Automatic source language detection for any language
- Default routing:
  - Uzbek → English
  - Any other language → Uzbek (Latin script)
- Explicit target language support via message prefixes (`to English:`, `ruscha:`, `/to de`) or persistent per-user setting (`/to <language>`, `/lang`)
- Preserves formatting, line breaks, lists, emojis, hashtags, links, `@mentions`, and code/usernames
- Splits long translations across Telegram's 4096-character message limit
- Passes emojis/numbers/symbols through unchanged

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env` (see `.env.example`):
   - `BOT_TOKEN` — Telegram bot token from `@BotFather`
   - `GEMINI_API_KEY` — Gemini API key from Google AI Studio
   - `GEMINI_MODEL` — Optional (defaults to `gemini-3.5-flash-lite`)
3. Run in development mode:
   ```bash
   npm run dev
   ```
4. Build and run in production:
   ```bash
   npm run build
   npm start
   ```

## Tests

```bash
npm test
```
