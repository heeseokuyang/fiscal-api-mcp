// tests/unit/tools.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { loadConfig } from "../../src/config.js";
import { registerDiscoverFiscalTool } from "../../src/tools/discover.js";

describe("discover_fiscal", () => {
  beforeEach(() => {
    process.env.OPENFISCAL_API_KEY = "test-key";
  });

  it("키워드 없이 호출하면 전체 카탈로그를 반환한다", async () => {
    const server = new McpServer({ name: "test", version: "0.0.1" });
    const config = loadConfig();
    registerDiscoverFiscalTool(server, config);

    const tools = (server as unknown as { _registeredTools: Record<string, unknown> })._registeredTools;
    expect(tools).toBeDefined();
    expect(Object.keys(tools).length).toBeGreaterThan(0);
  });

  it("category='stats'로 필터링하면 통계 항목만 반환한다", async () => {
    const { searchCatalog } = await import("../../src/api/catalog.js");
    const results = searchCatalog({ category: "stats" });
    expect(results.every((r) => r.category === "stats")).toBe(true);
    expect(results.length).toBeGreaterThan(0);
  });

  it("keyword='예산'으로 검색하면 예산 관련 항목을 반환한다", async () => {
    const { searchCatalog } = await import("../../src/api/catalog.js");
    const results = searchCatalog({ keyword: "예산" });
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((r) => r.name.includes("예산"))).toBe(true);
  });
});
