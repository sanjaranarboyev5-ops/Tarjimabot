import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSystemInstruction, BASE_SYSTEM_PROMPT } from "../src/prompt.js";
import {
  extractInlineTargetLanguage,
  hasNoTranslatableLetters,
  parseLanguageCommandArg,
  resolveLanguageCode,
  splitTelegramMessage,
} from "../src/utils.js";

describe("hasNoTranslatableLetters", () => {
  it("returns true for emojis, numbers, symbols, and whitespace", () => {
    assert.equal(hasNoTranslatableLetters("123456"), true);
    assert.equal(hasNoTranslatableLetters("🔥🚀✨"), true);
    assert.equal(hasNoTranslatableLetters("100$ + 20% = ???"), true);
    assert.equal(hasNoTranslatableLetters("   \n\t "), true);
  });

  it("returns false when any script has letters", () => {
    assert.equal(hasNoTranslatableLetters("Salom! 🔥"), false);
    assert.equal(hasNoTranslatableLetters("Привет 123"), false);
    assert.equal(hasNoTranslatableLetters("مرحبا"), false);
    assert.equal(hasNoTranslatableLetters("日本語"), false);
  });
});

describe("splitTelegramMessage", () => {
  it("keeps short messages intact", () => {
    assert.deepEqual(splitTelegramMessage("Hello world", 4096), ["Hello world"]);
  });

  it("splits long messages cleanly on boundaries and preserves all content", () => {
    const p1 = "Word ".repeat(20);
    const p2 = "Line ".repeat(20);
    const text = `${p1}\n\n${p2}`;
    const chunks = splitTelegramMessage(text, 110);
    assert.ok(chunks.length >= 2);
    for (const chunk of chunks) {
      assert.ok(chunk.length <= 110);
    }
    assert.equal(chunks.join(""), text);
  });

  it("hard-splits a single oversized token without dropping characters", () => {
    const longToken = "a".repeat(250);
    const chunks = splitTelegramMessage(longToken, 100);
    assert.equal(chunks.length, 3);
    assert.equal(chunks.join(""), longToken);
  });
});

describe("parseLanguageCommandArg", () => {
  it("parses empty input as show", () => {
    assert.deepEqual(parseLanguageCommandArg("   "), { action: "show" });
  });

  it("parses reset keywords", () => {
    assert.deepEqual(parseLanguageCommandArg("auto"), { action: "reset" });
    assert.deepEqual(parseLanguageCommandArg(" RESET "), { action: "reset" });
  });

  it("parses target language names", () => {
    assert.deepEqual(parseLanguageCommandArg("  German "), {
      action: "set",
      language: "German",
    });
  });
});

describe("buildSystemInstruction", () => {
  it("returns base prompt when no default target language is set", () => {
    assert.equal(buildSystemInstruction(null), BASE_SYSTEM_PROMPT);
    assert.equal(buildSystemInstruction(undefined), BASE_SYSTEM_PROMPT);
  });

  it("appends user target language setting when provided", () => {
    const prompt = buildSystemInstruction("Russian");
    assert.ok(prompt.includes(BASE_SYSTEM_PROMPT));
    assert.ok(prompt.includes('"Russian"'));
  });
});

describe("resolveLanguageCode and extractInlineTargetLanguage", () => {
  it("resolves common Uzbek, English, Russian, and ISO language names", () => {
    assert.equal(resolveLanguageCode("ruscha"), "ru");
    assert.equal(resolveLanguageCode("English"), "en");
    assert.equal(resolveLanguageCode("Uzbek (Latin script)"), "uz");
    assert.equal(resolveLanguageCode("de"), "de");
  });

  it("extracts inline target directives without eating normal colons", () => {
    assert.deepEqual(extractInlineTargetLanguage("to English: Salom"), {
      targetCode: "en",
      cleanText: "Salom",
    });
    assert.deepEqual(extractInlineTargetLanguage("ruscha: Hello"), {
      targetCode: "ru",
      cleanText: "Hello",
    });
    assert.deepEqual(extractInlineTargetLanguage("/to de Salom"), {
      targetCode: "de",
      cleanText: "Salom",
    });
    assert.deepEqual(extractInlineTargetLanguage("Meeting time: 14:30"), {
      targetCode: null,
      cleanText: "Meeting time: 14:30",
    });
  });
});
