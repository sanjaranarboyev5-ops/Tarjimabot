import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export interface UserPreference {
  targetLanguage?: string;
}

type PrefsMap = Record<string, UserPreference>;

export class UserPrefsStore {
  private readonly filePath: string;
  private cache: PrefsMap = {};
  private loaded = false;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
  }

  async init(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        this.cache = parsed as PrefsMap;
      }
    } catch (err) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr.code !== "ENOENT") {
        throw err;
      }
      this.cache = {};
    }
    this.loaded = true;
  }

  async getTargetLanguage(userId: number | string): Promise<string | null> {
    await this.init();
    return this.cache[String(userId)]?.targetLanguage ?? null;
  }

  async setTargetLanguage(
    userId: number | string,
    targetLanguage: string | null,
  ): Promise<void> {
    await this.init();
    const key = String(userId);
    if (targetLanguage === null) {
      delete this.cache[key];
    } else {
      this.cache[key] = { ...this.cache[key], targetLanguage };
    }
    await this.persist();
  }

  private persist(): Promise<void> {
    const snapshot = JSON.stringify(this.cache, null, 2);
    this.writeQueue = this.writeQueue.then(async () => {
      const dir = path.dirname(this.filePath);
      await mkdir(dir, { recursive: true });
      const tmpPath = `${this.filePath}.tmp`;
      await writeFile(tmpPath, snapshot, "utf8");
      await rename(tmpPath, this.filePath);
    });
    return this.writeQueue;
  }
}
