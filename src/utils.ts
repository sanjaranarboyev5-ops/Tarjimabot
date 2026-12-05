const TELEGRAM_MAX_LENGTH = 4096;

/**
 * Returns true if the text contains no Unicode letters in any script
 * (meaning it consists solely of numbers, emojis, symbols, or whitespace).
 */
export function hasNoTranslatableLetters(text: string): boolean {
  return !/\p{L}/u.test(text);
}

/**
 * Splits a message into chunks that fit within a character limit,
 * preferring paragraph, line, and word boundaries.
 */
export function splitTelegramMessage(
  text: string,
  maxLength: number = TELEGRAM_MAX_LENGTH,
): string[] {
  if (text.length <= maxLength) {
    return [text];
  }

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > maxLength) {
    const window = remaining.slice(0, maxLength);
    let splitIndex = -1;

    const doubleNewline = window.lastIndexOf("\n\n");
    if (doubleNewline > maxLength * 0.4) {
      splitIndex = doubleNewline + 2;
    } else {
      const singleNewline = window.lastIndexOf("\n");
      if (singleNewline > maxLength * 0.4) {
        splitIndex = singleNewline + 1;
      } else {
        const space = window.lastIndexOf(" ");
        if (space > maxLength * 0.4) {
          splitIndex = space + 1;
        }
      }
    }

    if (splitIndex <= 0) {
      splitIndex = maxLength;
    }

    chunks.push(remaining.slice(0, splitIndex));
    remaining = remaining.slice(splitIndex);
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }

  return chunks;
}

const RESET_KEYWORDS = new Set([
  "auto",
  "default",
  "reset",
  "off",
  "none",
  "clear",
]);

/**
 * Parses a command argument for /to or /lang.
 * Returns `{ action: "show" }` if empty, `{ action: "reset" }` for reset keywords,
 * or `{ action: "set", language }` otherwise.
 */
export function parseLanguageCommandArg(
  rawArg: string,
):
  | { action: "show" }
  | { action: "reset" }
  | { action: "set"; language: string } {
  const cleaned = rawArg.trim();
  if (!cleaned) {
    return { action: "show" };
  }

  if (RESET_KEYWORDS.has(cleaned.toLowerCase())) {
    return { action: "reset" };
  }

  return { action: "set", language: cleaned };
}

const LANGUAGE_ALIASES: Record<string, string> = {
  en: "en",
  eng: "en",
  english: "en",
  ingliz: "en",
  inglizcha: "en",
  inglizce: "en",
  "инглизча": "en",
  "английский": "en",
  "на английский": "en",

  uz: "uz",
  uzb: "uz",
  uzbek: "uz",
  "uzbek (latin script)": "uz",
  "uzbek latin": "uz",
  "o'zbek": "uz",
  "o'zbekcha": "uz",
  "ozbek": "uz",
  "ozbekcha": "uz",
  uzbekcha: "uz",
  "узбекский": "uz",
  "ўзбекча": "uz",

  ru: "ru",
  rus: "ru",
  russian: "ru",
  ruscha: "ru",
  "русский": "ru",
  "русча": "ru",

  de: "de",
  deu: "de",
  german: "de",
  nemis: "de",
  nemischa: "de",
  deutsch: "de",
  "немецкий": "de",

  tr: "tr",
  tur: "tr",
  turkish: "tr",
  turk: "tr",
  turkcha: "tr",
  "türkçe": "tr",
  "турецкий": "tr",

  ar: "ar",
  arabic: "ar",
  arab: "ar",
  arabcha: "ar",
  "العربية": "ar",
  "арабский": "ar",

  fr: "fr",
  french: "fr",
  fransuz: "fr",
  fransuzcha: "fr",
  "français": "fr",
  "французский": "fr",

  es: "es",
  spanish: "es",
  ispan: "es",
  ispancha: "es",
  "español": "es",
  "испанский": "es",

  it: "it",
  italian: "it",
  italyan: "it",
  italyancha: "it",

  pt: "pt",
  portuguese: "pt",
  portugalcha: "pt",

  zh: "zh-CN",
  "zh-cn": "zh-CN",
  "zh-tw": "zh-TW",
  chinese: "zh-CN",
  xitoy: "zh-CN",
  xitoycha: "zh-CN",
  "китайский": "zh-CN",

  ko: "ko",
  korean: "ko",
  koreys: "ko",
  koreyscha: "ko",
  "корейский": "ko",

  ja: "ja",
  jp: "ja",
  japanese: "ja",
  yapon: "ja",
  yaponcha: "ja",
  "японский": "ja",

  kk: "kk",
  kazakh: "kk",
  qozoq: "kk",
  qozoqcha: "kk",

  ky: "ky",
  kyrgyz: "ky",
  qirgiz: "ky",
  "qirg'izcha": "ky",

  tg: "tg",
  tajik: "tg",
  tojik: "tg",
  tojikcha: "tg",

  fa: "fa",
  persian: "fa",
  fors: "fa",
  forscha: "fa",

  hi: "hi",
  hindi: "hi",
  hind: "hi",
  hindcha: "hi",

  uk: "uk",
  ukrainian: "uk",
  ukrain: "uk",
  ukraincha: "uk",

  pl: "pl",
  polish: "pl",
  polyakcha: "pl",

  nl: "nl",
  dutch: "nl",
  gollandcha: "nl",

  id: "id",
  indonesian: "id",
  indonezcha: "id",

  az: "az",
  azerbaijani: "az",
  ozarbayjoncha: "az",
};

/**
 * Resolves a human-readable language name or code to a Google Translate language code.
 */
export function resolveLanguageCode(input: string): string | null {
  const normalized = input
    .trim()
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/^(to|into|на|ga)\s+/i, "")
    .replace(/[:\-]+$/g, "")
    .trim();

  if (LANGUAGE_ALIASES[normalized]) {
    return LANGUAGE_ALIASES[normalized];
  }

  // Fallback for standard ISO 639-1 two-letter codes or xx-YY tags
  if (/^[a-z]{2}(-[a-z]{2})?$/i.test(normalized)) {
    return normalized.toLowerCase();
  }

  return null;
}

/**
 * Extracts an explicit inline target language directive at the start of a message,
 * such as "to English: ...", "ruscha: ...", or "/to de ...".
 */
export function extractInlineTargetLanguage(text: string): {
  targetCode: string | null;
  cleanText: string;
} {
  const patterns: RegExp[] = [
    /^\s*(?:to|into|на)\s+([^\n:]{2,30})\s*:\s*([\s\S]+)$/i,
    /^\s*\/to\s+([a-zA-Z-]{2,15})\s+([\s\S]+)$/i,
    /^\s*([^\s:]{3,25})\s*:\s*([\s\S]+)$/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const candidate = match[1].trim();
      const body = match[2];
      const code = resolveLanguageCode(candidate);
      if (code && body.trim().length > 0) {
        return { targetCode: code, cleanText: body };
      }
    }
  }

  return { targetCode: null, cleanText: text };
}
