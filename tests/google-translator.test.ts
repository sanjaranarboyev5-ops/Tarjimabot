import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GoogleTranslateTranslator, type FetchLike } from "../src/google-translator.js";

function createMockFetch(
  handler: (url: string, body: string) => { translated: string; detected: string },
): {
  fetchMock: FetchLike;
  calls: Array<{ tl: string; q: string }>;
} {
  const calls: Array<{ tl: string; q: string }> = [];
  const fetchMock: FetchLike = async (input, init) => {
    const urlStr = typeof input === "string" ? input : input.toString();
    const url = new URL(urlStr);
    const tl = url.searchParams.get("tl") ?? "";
    const bodyParams = new URLSearchParams(String(init?.body ?? ""));
    const q = bodyParams.get("q") ?? "";
    calls.push({ tl, q });
    const result = handler(urlStr, q);
    return new Response(JSON.stringify([[[result.translated, q, null, null, 1]], null, result.detected]), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  return { fetchMock, calls };
}

describe("GoogleTranslateTranslator", () => {
  it("routes Uzbek text to English in auto mode", async () => {
    const { fetchMock, calls } = createMockFetch((_url, q) => ({
      translated: `EN:${q}`,
      detected: "uz",
    }));
    const translator = new GoogleTranslateTranslator(fetchMock);

    const out = await translator.translate("Salom dunyo");
    assert.equal(out, "EN:Salom dunyo");
    assert.deepEqual(calls, [{ tl: "en", q: "Salom dunyo" }]);
  });

  it("routes non-Uzbek text to Uzbek (Latin) in auto mode", async () => {
    const { fetchMock, calls } = createMockFetch((url, q) => {
      const tl = new URL(url).searchParams.get("tl");
      return {
        translated: tl === "uz" ? `UZ:${q}` : `EN:${q}`,
        detected: "ru",
      };
    });
    const translator = new GoogleTranslateTranslator(fetchMock);

    const out = await translator.translate("Привет мир");
    assert.equal(out, "UZ:Привет мир");
    assert.deepEqual(calls, [
      { tl: "en", q: "Привет мир" },
      { tl: "uz", q: "Привет мир" },
    ]);
  });

  it("honors inline target language prefixes and preserves URLs, mentions, and code", async () => {
    const { fetchMock, calls } = createMockFetch((_url, q) => ({
      translated: `DE:${q}`,
      detected: "en",
    }));
    const translator = new GoogleTranslateTranslator(fetchMock);

    const out = await translator.translate(
      "to German: Check https://example.com with @alice using `npm start`",
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0].tl, "de");
    assert.ok(out.includes("https://example.com"));
    assert.ok(out.includes("@alice"));
    assert.ok(out.includes("`npm start`"));
  });

  it("uses bot default target language when no inline directive is present", async () => {
    const { fetchMock, calls } = createMockFetch((_url, q) => ({
      translated: `RU:${q}`,
      detected: "en",
    }));
    const translator = new GoogleTranslateTranslator(fetchMock);

    const out = await translator.translate("Good morning", "Russian");
    assert.equal(out, "RU:Good morning");
    assert.deepEqual(calls, [{ tl: "ru", q: "Good morning" }]);
  });
});
