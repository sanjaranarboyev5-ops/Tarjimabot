import type { Translator } from "./bot.js";
import {
  extractInlineTargetLanguage,
  resolveLanguageCode,
  splitTelegramMessage,
} from "./utils.js";

const GOOGLE_TRANSLATE_URL =
  "https://translate.googleapis.com/translate_a/single";

interface ProtectedText {
  masked: string;
  restore: (translated: string) => string;
}

/**
 * Protects fenced code blocks, inline code, URLs, and @mentions from being translated.
 */
function protectNonTranslatableTokens(input: string): ProtectedText {
  const tokens: string[] = [];
  const tokenRegex =
    /```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s<>()]+|@[a-zA-Z0-9_]{3,}/g;

  const masked = input.replace(tokenRegex, (match) => {
    const idx = tokens.length;
    tokens.push(match);
    return `[[[${idx}]]]`;
  });

  const restore = (translated: string): string =>
    translated.replace(/\[\[\[\s*(\d+)\s*\]\]\]/g, (orig, numStr) => {
      const idx = Number(numStr);
      return Number.isInteger(idx) && tokens[idx] !== undefined
        ? tokens[idx]
        : orig;
    });

  return { masked, restore };
}

interface GoogleTranslateRawResponse {
  translatedText: string;
  detectedSourceLang: string;
}

export type FetchLike = typeof fetch;

export class GoogleTranslateTranslator implements Translator {
  private readonly fetchImpl: FetchLike;

  constructor(fetchImpl: FetchLike = fetch) {
    this.fetchImpl = fetchImpl;
  }

  async translate(
    text: string,
    defaultTargetLanguage?: string | null,
  ): Promise<string> {
    const { targetCode: inlineTarget, cleanText } =
      extractInlineTargetLanguage(text);

    const botTarget = defaultTargetLanguage
      ? resolveLanguageCode(defaultTargetLanguage)
      : null;

    const explicitTarget = inlineTarget ?? botTarget;

    const { masked, restore } = protectNonTranslatableTokens(cleanText);
    const chunks = splitTelegramMessage(masked, 3500);

    if (explicitTarget) {
      const translatedChunks = await Promise.all(
        chunks.map((chunk) => this.translateChunk(chunk, explicitTarget)),
      );
      return restore(translatedChunks.map((c) => c.translatedText).join(""));
    }

    // Auto mode: detect source language first.
    // Uzbek -> English; any other language -> Uzbek (Latin script).
    const firstProbe = await this.translateChunk(chunks[0], "en");
    const detected = firstProbe.detectedSourceLang.toLowerCase();

    if (detected === "uz") {
      if (chunks.length === 1) {
        return restore(firstProbe.translatedText);
      }
      const rest = await Promise.all(
        chunks.slice(1).map((chunk) => this.translateChunk(chunk, "en")),
      );
      return restore(
        [firstProbe.translatedText, ...rest.map((r) => r.translatedText)].join(
          "",
        ),
      );
    }

    const uzChunks = await Promise.all(
      chunks.map((chunk) => this.translateChunk(chunk, "uz")),
    );
    return restore(uzChunks.map((c) => c.translatedText).join(""));
  }

  private async translateChunk(
    text: string,
    targetLang: string,
  ): Promise<GoogleTranslateRawResponse> {
    const params = new URLSearchParams({
      client: "gtx",
      sl: "auto",
      tl: targetLang,
      dt: "t",
    });

    const body = new URLSearchParams({ q: text });
    const response = await this.fetchImpl(
      `${GOOGLE_TRANSLATE_URL}?${params.toString()}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body: body.toString(),
      },
    );

    if (!response.ok) {
      throw new Error(
        `Google Translate HTTP error: ${response.status} ${response.statusText}`,
      );
    }

    const data = (await response.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) {
      throw new Error("Unexpected response format from Google Translate");
    }

    const translatedText = (data[0] as unknown[])
      .map((segment) =>
        Array.isArray(segment) && typeof segment[0] === "string"
          ? segment[0]
          : "",
      )
      .join("");

    const detectedSourceLang =
      typeof data[2] === "string" ? data[2] : "auto";

    return { translatedText, detectedSourceLang };
  }
}
