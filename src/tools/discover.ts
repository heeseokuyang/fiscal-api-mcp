// src/tools/discover.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { searchCatalog, type FiscalCategory, type FiscalSource } from "../api/catalog.js";

export function registerDiscoverFiscalTool(
  server: McpServer,
  _config: AppConfig,
): void {
  server.tool(
    "discover_fiscal",
    `재정 API 카탈로그를 키워드·카테고리·소스로 탐색합니다.
전용 도구가 없는 데이터(민간투자사업, 기금 현황 등)의 API 코드를 찾아 query_fiscal로 직접 호출하세요.
category 값: budget(예산) / settlement(결산) / performance(집행실적) / stats(통계) / other`,
    {
      keyword: z.string().optional().describe("검색 키워드 (예: 예산, 결산, 채무)"),
      category: z
        .enum(["budget", "settlement", "performance", "stats", "other"])
        .optional()
        .describe("카테고리 필터"),
      source: z
        .enum(["openfiscal", "datagokr", "nabostats"])
        .optional()
        .describe("데이터 소스 필터"),
    },
    async (params) => {
      try {
        const results = searchCatalog({
          keyword: params.keyword,
          category: params.category as FiscalCategory | undefined,
          source: params.source as FiscalSource | undefined,
        });

        if (results.length === 0) {
          return {
            content: [{ type: "text" as const, text: JSON.stringify({ results: [], message: "검색 결과가 없습니다. keyword나 category를 변경해보세요." }) }],
          };
        }

        return {
          content: [{ type: "text" as const, text: JSON.stringify({ total: results.length, results }) }],
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          content: [{ type: "text" as const, text: JSON.stringify({ error: message }) }],
          isError: true,
        };
      }
    },
  );
}
