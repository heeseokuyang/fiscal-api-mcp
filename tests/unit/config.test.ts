// tests/unit/config.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { loadConfig } from "../../src/config.js";

describe("loadConfig", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.OPENFISCAL_API_KEY = "test-key";
  });

  afterEach(() => {
    Object.keys(process.env).forEach((k) => {
      if (!(k in originalEnv)) delete process.env[k];
    });
    Object.assign(process.env, originalEnv);
  });

  it("OPENFISCAL_API_KEY가 있으면 설정을 반환한다", () => {
    const config = loadConfig();
    expect(config.apiKeys.openfiscalApiKey).toBe("test-key");
  });

  it("DATAGOKR_API_KEY가 없으면 undefined를 반환한다", () => {
    delete process.env.DATAGOKR_API_KEY;
    const config = loadConfig();
    expect(config.apiKeys.dataGoKrApiKey).toBeUndefined();
  });

  it("NABOSTATS_API_KEY가 없으면 undefined를 반환한다", () => {
    delete process.env.NABOSTATS_API_KEY;
    const config = loadConfig();
    expect(config.apiKeys.nabostatsApiKey).toBeUndefined();
  });

  it("OPENFISCAL_API_KEY가 없으면 에러를 던진다", () => {
    delete process.env.OPENFISCAL_API_KEY;
    expect(() => loadConfig()).toThrow("OPENFISCAL_API_KEY");
  });

  it("기본 transport는 stdio이다", () => {
    const config = loadConfig();
    expect(config.server.transport).toBe("stdio");
  });

  it("캐시 TTL 기본값: 예산/결산 86400초, 재정사업 21600초, 집행실적 3600초", () => {
    const config = loadConfig();
    expect(config.cache.ttlBudget).toBe(86400);
    expect(config.cache.ttlProgram).toBe(21600);
    expect(config.cache.ttlExecution).toBe(3600);
  });

  it("OPENFISCAL_API_KEY가 공백만 있으면 에러를 던진다", () => {
    process.env.OPENFISCAL_API_KEY = "   ";
    expect(() => loadConfig()).toThrow("OPENFISCAL_API_KEY");
  });

  it("DATAGOKR_API_KEY가 있으면 값을 반환한다", () => {
    process.env.DATAGOKR_API_KEY = "datagokr-key";
    const config = loadConfig();
    expect(config.apiKeys.dataGoKrApiKey).toBe("datagokr-key");
  });

  it("CACHE_ENABLED=false이면 enabled가 false이다", () => {
    process.env.CACHE_ENABLED = "false";
    const config = loadConfig();
    expect(config.cache.enabled).toBe(false);
  });

  it("MCP_TRANSPORT에 유효하지 않은 값이면 에러를 던진다", () => {
    process.env.MCP_TRANSPORT = "grpc";
    expect(() => loadConfig()).toThrow("MCP_TRANSPORT");
  });
});
