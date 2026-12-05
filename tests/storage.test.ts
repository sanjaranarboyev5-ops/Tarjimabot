import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { UserPrefsStore } from "../src/storage.js";

describe("UserPrefsStore", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        await rm(dir, { recursive: true, force: true });
      }
    }
  });

  it("persists and reloads user target language preferences", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "tarjima-prefs-"));
    tempDirs.push(dir);
    const prefsPath = path.join(dir, "prefs.json");

    const store1 = new UserPrefsStore(prefsPath);
    assert.equal(await store1.getTargetLanguage(1001), null);

    await store1.setTargetLanguage(1001, "Russian");
    await store1.setTargetLanguage(1002, "German");

    const store2 = new UserPrefsStore(prefsPath);
    assert.equal(await store2.getTargetLanguage(1001), "Russian");
    assert.equal(await store2.getTargetLanguage(1002), "German");

    await store2.setTargetLanguage(1001, null);
    const store3 = new UserPrefsStore(prefsPath);
    assert.equal(await store3.getTargetLanguage(1001), null);
    assert.equal(await store3.getTargetLanguage(1002), "German");
  });
});
