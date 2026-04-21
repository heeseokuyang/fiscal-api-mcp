// src/tools/fiscal-stats.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

const STAT_CODE_MAP = {
  totals: "NABO_FISCAL_TOTAL",
  tax_burden: "NABO_TAX_BURDEN",
  debt: "NABO_NATIONAL_DEBT",
} as const;

export function registerFiscalStatsTool(
  server: McpServer,
  config: AppConfig,
  client: ReturnType<typeof createFiscalClient>,
): void {

  server.tool(
    "fiscal_stats",
    `국가 재정총량·조세부담률·국가채무 통계를 조회합니다. (NABOSTATS — 국회예산정책처)
GDP 대비 재정 규모, 연도별 추이 분석에 활용하세요.
NABOSTATS_API_KEY가 필요합니다. stat_type: totals(재정총량) / tax_burden(조세부담률) / debt(국가채무)`,
    {
      stat_type: z
        .enum(["totals", "tax_burden", "debt"])
        .describe("통계 유형: totals(재정총량) / tax_burden(조세부담률) / debt(국가채무)"),
      year_from: z.number().optional().describe("시작 연도 (예: 2015)"),
      year_to: z.number().optional().describe("종료 연도 (예: 2024)"),
    },
    async (params) => {
      try {
        const statCode = STAT_CODE_MAP[params.stat_type];
        const queryParams: Record<string, string | number> = {};
        if (params.year_from) queryParams.START_YEAR = params.year_from;
        if (params.year_to) queryParams.END_YEAR = params.year_to;

        const result = await client.fetchNaboStats(statCode, queryParams);

        return {
          content: [{ type: "text" as const, text: JSON.stringify({ stat_type: params.stat_type, totalCount: result.totalCount, rows: result.rows }) }],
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
