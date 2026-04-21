// src/tools/fiscal-ministry.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

const CURRENT_YEAR = new Date().getFullYear();

export function registerFiscalMinistryTool(
  server: McpServer,
  config: AppConfig,
  client: ReturnType<typeof createFiscalClient>,
): void {

  server.tool(
    "fiscal_ministry",
    `부처 단위 재정현황을 조회합니다. 부처명 부분 일치 검색을 지원합니다.
ministry_code를 확보하여 fiscal_budget·fiscal_settlement·fiscal_program 체이닝에 활용하세요.
예시: fiscal_ministry(ministry_name="기재부") → ministry_code 확보 → fiscal_budget(ministry_code=...)`,
    {
      ministry_name: z.string().optional().describe('부처명 부분 일치 (예: "기재부", "교육부")'),
      ministry_code: z.string().optional().describe("기관 코드 (직접 지정)"),
      year: z.number().optional().describe(`회계연도 (기본: ${CURRENT_YEAR})`),
    },
    async (params) => {
      try {
        const year = params.year ?? CURRENT_YEAR;
        const queryParams: Record<string, string | number> = { YEAR: year };
        if (params.ministry_code) queryParams.MINISTRY_CD = params.ministry_code;

        const result = await client.fetchOpenFiscal("FSCMINISTRY", queryParams);

        let rows = result.rows;
        if (params.ministry_name) {
          const lower = params.ministry_name.toLowerCase();
          rows = rows.filter((r) => {
            const name = String(r.MINISTRY_NM ?? r.MINIS_NM ?? "").toLowerCase();
            return name.includes(lower);
          });
        }

        if (rows.length === 0) {
          return {
            content: [{ type: "text" as const, text: JSON.stringify({ message: "해당 부처를 찾을 수 없습니다.", year }) }],
          };
        }

        const formatted = rows.map((r) => ({
          부처명: r.MINISTRY_NM ?? r.MINIS_NM,
          부처코드: r.MINISTRY_CD ?? r.MINIS_CD,
          예산액: r.BUDGET_AMT,
          집행액: r.EXEC_AMT,
          회계연도: r.YEAR ?? year,
        }));

        return {
          content: [{ type: "text" as const, text: JSON.stringify({ year, total: rows.length, ministries: formatted }) }],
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
