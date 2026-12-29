import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("logging configuration", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DOTENV_CONFIG_PATH", "/nonexistent/log-level-test.env");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("defaults to a usable info logger", async () => {
    vi.stubEnv("LOG_LEVEL", undefined);
    const { config } = await import("./config.js");
    const { logger } = await import("./logger.js");
    expect(config.logLevel).toBe("info");
    expect(logger.level).toBe("info");
  });

  it.each(["trace", "debug", "info", "warn", "error", "fatal", "silent"])(
    "initializes the logger with %s",
    async (level) => {
      vi.stubEnv("LOG_LEVEL", level);
      const { config } = await import("./config.js");
      const { logger } = await import("./logger.js");
      expect(config.logLevel).toBe(level);
      expect(logger.level).toBe(level);
    }
  );

  it.each(["", "notice", "INFO", "warning", " info "])(
    "rejects unsupported LOG_LEVEL %j while loading configuration",
    async (level) => {
      vi.stubEnv("LOG_LEVEL", level);
      await expect(import("./config.js")).rejects.toMatchObject({
        issues: [{ path: ["LOG_LEVEL"], code: "invalid_enum_value" }]
      });
    }
  );
});
