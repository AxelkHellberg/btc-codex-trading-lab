import pino from "pino";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OnchainIngestor } from "./services/onchainIngestor.js";

vi.mock("dotenv/config", () => ({}));

const originalEnvironment = process.env;

beforeEach(() => {
  vi.resetModules();
  process.env = { NODE_ENV: "test" };
});

afterEach(() => {
  process.env = originalEnvironment;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ONCHAIN_BASE_URL", () => {
  it.each([
    "ftp://mempool.example/api",
    "ws://mempool.example/api",
    "https://user:password@mempool.example/api",
    "https://user@mempool.example/api",
    "https://mempool.example/api?cache=1",
    "https://mempool.example/api?",
    "https://mempool.example/api#section",
    "https://mempool.example/api#",
    "/relative/api",
    "not a URL"
  ])("rejects an unusable API base %s before ingestion", async (baseUrl) => {
    process.env.ONCHAIN_BASE_URL = baseUrl;
    await expect(import("./config.js")).rejects.toThrow("ONCHAIN_BASE_URL");
  });

  it("retains the default base URL", async () => {
    const { config } = await import("./config.js");
    expect(config.onchainBaseUrl).toBe("https://mempool.space/api");
  });

  it.each([
    ["https://mempool.example/api/", "https://mempool.example/api"],
    ["https://mempool.example/api///", "https://mempool.example/api"],
    ["http://127.0.0.1:8080/custom/api/", "http://127.0.0.1:8080/custom/api"],
    ["https://mempool.example/", "https://mempool.example"],
    ["  https://mempool.example/custom/api/  ", "https://mempool.example/custom/api"]
  ])("requests each endpoint beneath %s", async (baseUrl, expectedBase) => {
    process.env.ONCHAIN_BASE_URL = baseUrl;
    const { config } = await import("./config.js");
    const requested: string[] = [];
    const payloads = [
      { count: 12 },
      { fastestFee: 3, halfHourFee: 2, hourFee: 1 },
      "840000",
      { progressPercent: 40 }
    ];
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      requested.push(input);
      const payload = payloads[requested.length - 1];
      return new Response(typeof payload === "string" ? payload : JSON.stringify(payload));
    }));
    const onSnapshot = vi.fn();
    const ingestor = new OnchainIngestor(config, pino({ level: "silent" }), onSnapshot);

    try {
      await ingestor.start();
    } finally {
      ingestor.stop();
    }

    expect(config.onchainBaseUrl).toBe(expectedBase);
    expect(requested).toEqual([
      `${expectedBase}/mempool`,
      `${expectedBase}/v1/fees/recommended`,
      `${expectedBase}/blocks/tip/height`,
      `${expectedBase}/v1/difficulty-adjustment`
    ]);
    expect(onSnapshot).toHaveBeenCalledOnce();
    expect(onSnapshot).toHaveBeenCalledWith(expect.objectContaining({
      mempoolTxCount: 12,
      tipHeight: 840000,
      fastestFee: 3
    }));
  });
});
