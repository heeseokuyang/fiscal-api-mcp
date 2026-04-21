// src/tools/query.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

export function registerQueryFiscalTool(
  server: McpServer,
  config: AppConfig,
  client: ReturnType<typeof createFiscalClient>,
): void {

  server.tool(
    "query_fiscal",
    `API 코드를 직접 지정해 재정 데이터를 호출합니다.
먼저 discover_fiscal로 API 코드를 찾은 후 사용하세요.
source 기본값은 openfiscal입니다. datagokr 소스는 DATAGOKR_API_KEY가 필요합니다.`,
    {
      api_code: z.string().describe("API 코드 (discover_fiscal로 확인)"),
      params: z.record(z.union([z.string(), z.number()])).optional().describe("추가 쿼리 파라미터"),
      source: z
        .enum(["openfiscal", "datagokr", "nabostats"])
        .optional()
        .describe("데이터 소스 (기본: openfiscal)"),
    },
    async (input) => {
      try {
        const source = input.source ?? "openfiscal";
        const extraParams = input.params ?? {};
        let result;

        if (source === "openfiscal") {
          result = await client.fetchOpenFiscal(input.api_code, extraParams);
        } else if (source === "datagokr") {
          result = await client.fetchDataGoKr(input.api_code, extraParams);
        } else {
          result = await client.fetchNaboStats(input.api_code, extraParams);
        }

        return {
          content: [{ type: "text" as const, text: JSON.stringify({ totalCount: result.totalCount, rows: result.rows }) }],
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
