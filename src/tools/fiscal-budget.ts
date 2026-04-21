// src/tools/fiscal-budget.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

export function registerFiscalBudgetTool(
  server: McpServer,
  config: AppConfig,
  client: ReturnType<typeof createFiscalClient>,
): void {

  server.tool(
    "fiscal_budget",
    `예산안 데이터를 조회합니다. year가 필수입니다.
분야별·부처별·사업별 예산 조회를 지원합니다.
fiscal_settlement(year=동일)와 함께 호출하면 예산 대비 집행률 분석이 가능합니다.
account_type: general(일반회계) / special(특별회계) / fund(기금)`,
    {
      year: z.number().describe("회계연도 (필수, 예: 2024)"),
      ministry_code: z.string().optional().describe("부처 코드 (fiscal_ministry로 확보)"),
      sector: z.string().optional().describe('분야 (예: "교육", "국방", "복지")'),
      account_type: z
        .enum(["general", "special", "fund"])
        .optional()
        .describe("회계 구분: general(일반) / special(특별) / fund(기금)"),
      program_code: z.string().optional().describe("세부사업 코드"),
    },
    async (params) => {
      try {
        const queryParams: Record<string, string | number> = { YEAR: params.year };
        if (params.ministry_code) queryParams.MINISTRY_CD = params.ministry_code;
        if (params.sector) queryParams.SECTOR_NM = params.sector;
        if (params.program_code) queryParams.PGM_CD = params.program_code;
        if (params.account_type) {
          const accountMap = { general: "1", special: "2", fund: "3" };
          queryParams.ACNT_TYPE = accountMap[params.account_type];
        }

        // data.go.kr 분야별 예산현황 우선, 없으면 openfiscal fallback
        let result;
        if (params.sector && config.apiKeys.dataGoKrApiKey) {
          result = await client.fetchDataGoKr(
            "1741000/getOddiSectorAnnualBudgetPrgsInfoInqireService",
            { year: params.year, sectorNm: params.sector ?? "" },
          );
        } else {
          result = await client.fetchOpenFiscal("FSCPGMBUDGET", queryParams);
        }

        const formatted = result.rows.map((r) => ({
          회계연도: r.YEAR ?? r.year ?? params.year,
          부처명: r.MINISTRY_NM ?? r.ministryNm ?? r.orgnztNm,
          부처코드: r.MINISTRY_CD ?? r.ministryCd,
          사업명: r.PGM_NM ?? r.pgmNm ?? r.bizNm,
          예산액: r.BUDGET_AMT ?? r.budgetAmt,
          분야: r.SECTOR_NM ?? r.sectorNm,
        }));

        return {
          content: [{ type: "text" as const, text: JSON.stringify({ year: params.year, totalCount: result.totalCount, items: formatted }) }],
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
