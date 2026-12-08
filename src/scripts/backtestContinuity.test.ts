import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  filters: vi.fn(async () => ({ tickSize: 0.1, stepSize: 0.001, minQty: 0.001 })),
  market: vi.fn(async (_snapshot: { timestamp: number; priceChangePct1m: number }) => null),
  plan: vi.fn(() => ({})),
  evaluate: vi.fn(() => ({ approved: false })),
  info: vi.fn(),
  error: vi.fn()
}));

vi.mock("../config.js", () => ({
  config: {
    paperStartingBalance: 10_000,
    symbol: "BTCUSDT",
    binance: { restBaseUrl: "https://offline.test", wsBaseUrl: "wss://offline.test" }
  }
}));
vi.mock("../infra/binance/binanceFuturesClient.js", () => ({
  BinanceFuturesClient: class { getSymbolFilters = harness.filters; }
}));
vi.mock("../logger.js", () => ({ logger: { info: harness.info, error: harness.error } }));
vi.mock("../services/brokers.js", () => ({
  PaperBroker: class {
    onMarketSnapshot = harness.market;
    getState() {
      return {
        positionState: { side: "flat" },
        accountState: { equity: 10_000 }
      };
    }
  }
}));
vi.mock("../services/strategyPlanner.js", () => ({
  StrategyPlanner: class { plan = harness.plan; }
}));
vi.mock("../services/riskEngine.js", () => ({
  RiskEngine: class { evaluate = harness.evaluate; }
}));

const minute = 60_000;
const start = Date.UTC(2026, 0, 1);
const kline = (index: number): unknown[] => {
  const open = start + index * minute;
  const price = index >= 61 ? "110" : "100";
  return [open, price, price, price, price, "10", open + minute - 1, "0", 0, "0", "0", "0"];
};
const rows = () => Array.from({ length: 62 }, (_, index) => kline(index));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("BACKTEST_DAYS", "1");
  vi.stubEnv("BACKTEST_INITIAL_BALANCE", "10000");
  vi.spyOn(Date, "now").mockReturnValue(start + 2 * 60 * minute);
  vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const replay = async (pages: unknown[][][]) => {
  const fetchMock = vi.fn();
  for (const page of pages) {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page), { status: 200 }));
  }
  fetchMock.mockImplementation(async () => new Response("[]", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);

  await import("./backtest.js");
  await vi.waitFor(() => expect(harness.info.mock.calls.length + harness.error.mock.calls.length).toBe(1));
  return fetchMock;
};

const expectRejectedBeforeReplay = (message: RegExp) => {
  expect(harness.error).toHaveBeenCalledWith(
    { err: expect.objectContaining({ message: expect.stringMatching(message) }) },
    "Backtest failed"
  );
  expect(process.exit).toHaveBeenCalledWith(1);
  expect(harness.info).not.toHaveBeenCalled();
  expect(harness.filters).not.toHaveBeenCalled();
  expect(harness.market).not.toHaveBeenCalled();
  expect(harness.plan).not.toHaveBeenCalled();
  expect(harness.evaluate).not.toHaveBeenCalled();
};

describe("backtest replay continuity", () => {
  it.each([
    ["inside warmup", 30, 1],
    ["after warmup", 61, 10]
  ])("rejects missing minutes %s before evaluating any bar", async (_name, gapAt, missing) => {
    const page = Array.from({ length: 62 }, (_, index) => kline(index >= gapAt ? index + missing : index));

    await replay([page]);

    expectRejectedBeforeReplay(/BTCUSDT.*consecutive one-minute candles.*row \d+/);
  });

  it("rejects a gap across download pages before any filter or replay callback", async () => {
    await replay([rows().slice(0, 61), [kline(62)]]);

    expectRejectedBeforeReplay(/BTCUSDT.*consecutive one-minute candles.*row 62/);
  });

  it.each([1, 30_000, 60_001, 120_000])("rejects a %i ms candle interval before replay", async (width) => {
    const page = rows();
    page[61]![6] = start + 61 * minute + width - 1;

    await replay([page]);

    expectRejectedBeforeReplay(/BTCUSDT.*one-minute candle.*row 62/);
  });

  it("replays contiguous minute candles without changing their one-minute return", async () => {
    await replay([rows()]);

    expect(harness.error).not.toHaveBeenCalled();
    expect(process.exit).not.toHaveBeenCalled();
    expect(harness.info).toHaveBeenCalledWith(
      expect.objectContaining({ entries: 0, exits: 0 }), "Backtest completed"
    );
    expect(harness.market).toHaveBeenCalledTimes(2);
    expect(harness.market.mock.calls[1]![0]).toMatchObject({
      timestamp: start + 62 * minute - 1, priceChangePct1m: 10
    });
    expect(harness.plan).toHaveBeenCalledTimes(2);
    expect(harness.evaluate).toHaveBeenCalledTimes(2);
  });

  it("accepts contiguous intervals across short pages and a partial requested range", async () => {
    const fetchMock = await replay([rows().slice(0, 37), rows().slice(37)]);

    expect(harness.error).not.toHaveBeenCalled();
    expect(harness.market).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]![0]).toContain(`startTime=${start - 22 * 60 * minute}`);
    expect(harness.info).toHaveBeenCalledWith(expect.anything(), "Backtest completed");
  });
});
