import { GoogleGenAI } from "@google/genai";
import { buildSystemInstruction } from "./prompt.js";
import type { Translator } from "./bot.js";

export interface GeminiTranslatorOptions {
  apiKey: string;
  model?: string;
}

export class GeminiTranslator implements Translator {
  private readonly ai: GoogleGenAI;
  private readonly model: string;

  constructor(options: GeminiTranslatorOptions) {
    this.ai = new GoogleGenAI({ apiKey: options.apiKey });
    this.model = options.model ?? "gemini-3.5-flash-lite";
  }

  async translate(
    text: string,
    defaultTargetLanguage?: string | null,
  ): Promise<string> {
    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: text,
      config: {
        systemInstruction: buildSystemInstruction(defaultTargetLanguage),
        temperature: 0.2,
      },
    });

    const result = response.text?.trim();
    if (!result) {
      throw new Error("Empty translation response from Gemini");
    }
    return result;
  }
}
