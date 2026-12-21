import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const loadSymbol = (symbol?: string) => {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    NODE_ENV: "test",
    DOTENV_CONFIG_PATH: "/dev/null"
  };
  if (symbol !== undefined) {
    env.SYMBOL = symbol;
  }

  return spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "-e",
      'const { config } = await import("./src/config.ts"); process.stdout.write(JSON.stringify({ symbol: config.symbol }));'
    ],
    {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      env,
      encoding: "utf8",
      timeout: 10_000
    }
  );
};

describe("configured symbol", () => {
  it.each([
    [undefined, "BTCUSDT"],
    ["btcusdt", "BTCUSDT"],
    [" btcusdt ", "BTCUSDT"],
    ["\t1000shibusdt\n", "1000SHIBUSDT"],
    ["btcusd_perp", "BTCUSD_PERP"]
  ])("normalizes %j to %s through the configuration entrypoint", (input, expected) => {
    const result = loadSymbol(input);

    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ symbol: expected });
  });

  it.each(["", " ", "\t\n\r"])("rejects blank symbol %j during configuration loading", (input) => {
    const result = loadSymbol(input);

    expect(result.error).toBeUndefined();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('"SYMBOL"');
    expect(result.stdout).toBe("");
  });
});
