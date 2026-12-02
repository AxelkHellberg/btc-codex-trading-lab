import type { AppConfig } from "../config.js";

// Unit tests supply their own configuration instead of loading .env or process.env.
export const createTestConfig = (): AppConfig => ({
  nodeEnv: "test",
  port: 3000,
  logLevel: "silent",
  tradingMode: "paper",
  symbol: "BTCUSDT",
  binance: {
    restBaseUrl: "https://exchange.example.invalid",
    wsBaseUrl: "wss://exchange.example.invalid/stream",
    apiKey: "",
    apiSecret: ""
  },
  postgresUrl: "postgres://localhost/test",
  redisUrl: "redis://localhost:6379/1",
  telegram: {},
  feeds: { news: [], macro: [] },
  onchainBaseUrl: "https://onchain.example.invalid/api",
  riskPolicy: {
    riskPerTrade: 0.005,
    maxLeverage: 3,
    maxDailyLoss: 0.02,
    maxWeeklyDrawdown: 0.05,
    maxOpenPositions: 1,
    cooldownMinutes: 60,
    minRiskReward: 1.5
  },
  slippageBps: 3,
  takerFeeBps: 4,
  paperStartingBalance: 10_000,
  codex: { timeoutMs: 45_000, model: "test-model", useCliFallback: false }
});
