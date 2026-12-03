import { afterEach, describe, expect, it, vi } from "vitest";

const ORIGINAL_ENV = { ...process.env };

const loadConfig = async () => {
  vi.resetModules();
  return import("./config.js");
};

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.resetModules();
});

describe("config", () => {
  it.each([undefined, "", "  "])("defaults CODEX_USE_CLI_FALLBACK to true for %j", async (value) => {
    if (value === undefined) {
      delete process.env.CODEX_USE_CLI_FALLBACK;
    } else {
      process.env.CODEX_USE_CLI_FALLBACK = value;
    }

    const { config } = await loadConfig();

    expect(config.codex.useCliFallback).toBe(true);
  });

  it.each(["true", "TRUE", "1", "yes", "on", " On "])(
    "enables CODEX_USE_CLI_FALLBACK for %j",
    async (value) => {
      process.env.CODEX_USE_CLI_FALLBACK = value;

      const { config } = await loadConfig();
      expect(config.codex.useCliFallback).toBe(true);
    }
  );

  it.each(["false", "FALSE", "0", "no", "off", " OFF "])(
    "disables CODEX_USE_CLI_FALLBACK for %j",
    async (value) => {
      process.env.CODEX_USE_CLI_FALLBACK = value;

      const { config } = await loadConfig();
      expect(config.codex.useCliFallback).toBe(false);
    }
  );

  it.each(["flase", " disabled ", "2", "null", "true false"])(
    "rejects unknown CODEX_USE_CLI_FALLBACK token %j",
    async (value) => {
      process.env.CODEX_USE_CLI_FALLBACK = value;

      await expect(loadConfig()).rejects.toMatchObject({
        issues: [expect.objectContaining({
          code: "custom",
          path: ["CODEX_USE_CLI_FALLBACK"],
          message: "Expected true, 1, yes, on, false, 0, no, off, or a blank value"
        })]
      });
    }
  );

  it("trims and splits configured feed lists", async () => {
    process.env = {
      ...ORIGINAL_ENV,
      NEWS_FEEDS: " https://news.example/a.xml , ,https://news.example/b.xml ",
      MACRO_FEEDS: " https://macro.example/feed "
    };

    const { config } = await loadConfig();

    expect(config.feeds.news).toEqual([
      "https://news.example/a.xml",
      "https://news.example/b.xml"
    ]);
    expect(config.feeds.macro).toEqual(["https://macro.example/feed"]);
  });
});
