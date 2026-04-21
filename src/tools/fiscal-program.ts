// src/tools/fiscal-program.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

const CURRENT_YEAR = new Date().getFullYear();

export function registerFiscalProgramTool(
  server: McpServer,
  config: AppConfig,
  client: ReturnType<typeof createFiscalClient>,
): void {

  server.tool(
    "fiscal_program",
    `재정사업을 검색하고 예산·집행 현황을 조회합니다. (핵심 도구)
사업명·부처·연도로 검색하며, 단일 결과일 경우 예산+집행 통합 상세를 자동 반환합니다.
program_code 확보 후 fiscal_budget·fiscal_settlement 체이닝으로 시계열 분석이 가능합니다.`,
    {
      program_name: z.string().optional().describe("재정사업명 부분 일치 (예: 디지털, R&D)"),
      program_code: z.string().optional().describe("사업코드 (직접 지정 시 상세 즉시 반환)"),
      ministry_code: z.string().optional().describe("부처 코드"),
      year: z.number().optional().describe(`회계연도 (기본: ${CURRENT_YEAR})`),
    },
    async (params) => {
      try {
        const year = params.year ?? CURRENT_YEAR;
        const queryParams: Record<string, string | number> = { YEAR: year };
        if (params.program_code) queryParams.PGM_CD = params.program_code;
        if (params.ministry_code) queryParams.MINISTRY_CD = params.ministry_code;

        const listResult = await client.fetchOpenFiscal("FSCPGMBUDGET", queryParams);

        let rows = listResult.rows;
        if (params.program_name) {
          const lower = params.program_name.toLowerCase();
          rows = rows.filter((r) => {
            const name = String(r.PGM_NM ?? r.BIZ_NM ?? "").toLowerCase();
            return name.includes(lower);
          });
        }

        if (rows.length === 0) {
          return {
            content: [{ type: "text" as const, text: JSON.stringify({ message: "검색 조건에 맞는 재정사업이 없습니다.", year }) }],
          };
        }

        // 단일 결과면 집행실적까지 자동 조회
        if (rows.length === 1 && rows[0].PGM_CD) {
          const execResult = await client.fetchOpenFiscal("FSCPGMEXEC", {
            YEAR: year,
            PGM_CD: String(rows[0].PGM_CD),
          });

          return {
            content: [{
              type: "text" as const,
              text: JSON.stringify({
                year,
                program: {
                  사업코드: rows[0].PGM_CD,
                  사업명: rows[0].PGM_NM ?? rows[0].BIZ_NM,
                  부처명: rows[0].MINISTRY_NM,
                  예산액: rows[0].BUDGET_AMT,
                  집행실적: execResult.rows[0] ?? null,
                },
                hint: "program_code를 fiscal_budget(program_code=...) 또는 fiscal_settlement(...)에 전달하여 시계열 분석 가능",
              }),
            }],
          };
        }

        const formatted = rows.slice(0, 50).map((r) => ({
          사업코드: r.PGM_CD,
          사업명: r.PGM_NM ?? r.BIZ_NM,
          부처명: r.MINISTRY_NM,
          예산액: r.BUDGET_AMT,
        }));

        return {
          content: [{
            type: "text" as const,
            text: JSON.stringify({
              year,
              totalCount: rows.length,
              items: formatted,
              hint: rows.length > 1 ? "program_code를 직접 지정하면 집행실적 상세를 자동 반환합니다." : undefined,
            }),
          }],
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
