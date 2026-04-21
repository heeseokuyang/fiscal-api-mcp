// src/tools/fiscal-settlement.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

export function registerFiscalSettlementTool(
  server: McpServer,
  config: AppConfig,
  client: ReturnType<typeof createFiscalClient>,
): void {

  server.tool(
    "fiscal_settlement",
    `결산 데이터를 조회합니다. year가 필수입니다.
fiscal_budget(year=동일, ministry_code=동일)과 함께 호출하면 예산-결산 비교 데이터를 구성할 수 있습니다.
type: revenue(세입결산) / expenditure(세출결산)`,
    {
      year: z.number().describe("결산 회계연도 (필수, 예: 2023)"),
      ministry_code: z.string().optional().describe("부처 코드"),
      type: z
        .enum(["revenue", "expenditure"])
        .optional()
        .describe("세입(revenue) / 세출(expenditure) 구분 (기본: 세출)"),
    },
    async (params) => {
      try {
        const apiCode = params.type === "revenue" ? "FSCREVENUE" : "FSCEXPEND";
        const queryParams: Record<string, string | number> = { YEAR: params.year };
        if (params.ministry_code) queryParams.MINISTRY_CD = params.ministry_code;

        const result = await client.fetchOpenFiscal(apiCode, queryParams);

        const formatted = result.rows.map((r) => ({
          회계연도: r.YEAR ?? params.year,
          부처명: r.MINISTRY_NM,
          부처코드: r.MINISTRY_CD,
          예산현액: r.BUDGET_AMT,
          결산액: r.SETTLE_AMT,
          불용액: r.UNUSED_AMT,
          집행률: r.EXEC_RATE,
        }));

        return {
          content: [{ type: "text" as const, text: JSON.stringify({ year: params.year, type: params.type ?? "expenditure", totalCount: result.totalCount, items: formatted }) }],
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
