// tests/integration/openfiscal.test.ts
// 카테고리별 대표 API 실제 호출 통합 테스트

import { describe, it, expect } from "vitest";
import { loadConfig } from "../../src/config.js";
import { createFiscalClient } from "../../src/api/client.js";
import { FISCAL_CATALOG } from "../../src/api/catalog.js";

const config = loadConfig();
const client = createFiscalClient(config);
const YEAR = 2024;

describe("에러 처리", () => {
  it("카탈로그에 없는 API 코드 → 에러 반환", async () => {
    await expect(
      client.fetchOpenFiscal("INVALID_CODE_XYZ", {})
    ).rejects.toThrow();
  }, 15_000);

  it("필수 파라미터 누락 → 에러 반환", async () => {
    // VWFOEM2는 FSCL_YY, EXE_M, OFFC_CD 필수
    await expect(
      client.fetchOpenFiscal("VWFOEM2", {})
    ).rejects.toThrow();
  }, 15_000);
});

describe("예산(budget) API", () => {
  it("ExpenditureBudgetInit5 — 세부사업 본예산", async () => {
    const r = await client.fetchOpenFiscal("ExpenditureBudgetInit5", { FSCL_YY: YEAR });
    expect(r.totalCount).toBeGreaterThan(0);
    expect(r.rows.length).toBeGreaterThan(0);
    console.log(`세부사업 본예산: ${r.totalCount}건`);
  }, 20_000);
});

describe("결산(settlement) API", () => {
  it("RevenuesSettled — 세입 결산", async () => {
    const r = await client.fetchOpenFiscal("RevenuesSettled", { FSCL_YY: YEAR - 1 });
    expect(r.totalCount).toBeGreaterThan(0);
    console.log(`세입결산: ${r.totalCount}건`);
  }, 20_000);

  it("ExpendituresSettlement — 세출 결산", async () => {
    const r = await client.fetchOpenFiscal("ExpendituresSettlement", { FSCL_YY: YEAR - 1 });
    expect(r.totalCount).toBeGreaterThan(0);
    console.log(`세출결산: ${r.totalCount}건`);
  }, 20_000);

  it("DepartRevenExpenSettle — 소관별 결산", async () => {
    const r = await client.fetchOpenFiscal("DepartRevenExpenSettle", { FSCL_YY: YEAR - 1 });
    expect(r.totalCount).toBeGreaterThan(0);
    console.log(`소관별결산: ${r.totalCount}건`);
  }, 20_000);
});

describe("집행(execution) API", () => {
  it("VWFOED — 일별 지출운용상황", async () => {
    const r = await client.fetchOpenFiscal("VWFOED", { FSCL_YY: YEAR, EXE_M: "202401", EXE_DATE: "20240102" });
    expect(r.totalCount).toBeGreaterThan(0);
    console.log(`일별집행: ${r.totalCount}건`);
  }, 20_000);
});

describe("재정통계(stats) API", () => {
  it("GovernmentDebtYear — 연도별 국가채무", async () => {
    const r = await client.fetchOpenFiscal("GovernmentDebtYear", { OJ_YY: YEAR });
    expect(r.totalCount).toBeGreaterThan(0);
    const row = r.rows[0] as Record<string, unknown>;
    console.log(`국가채무: ${row.GOD_SUM_AMT}조원, GDP대비: ${row.GOD_GDP_CMPRT}%`);
  }, 20_000);

  it("OPFI152 — 성질별 국가채무추이", async () => {
    const r = await client.fetchOpenFiscal("OPFI152", { ACNT_YR: YEAR });
    expect(r.totalCount).toBeGreaterThan(0);
    console.log(`국가채무추이: ${r.totalCount}건`);
  }, 20_000);

  it("OPFI172 — 분야별 프로그램 예산", async () => {
    const r = await client.fetchOpenFiscal("OPFI172", { ACNT_YR: YEAR });
    expect(r.totalCount).toBeGreaterThan(0);
    console.log(`분야별예산: ${r.totalCount}건`);
  }, 20_000);
});

describe("총사업비(project) / 부담금(levy) API", () => {
  it("TotalProjectCost — 총사업비현황", async () => {
    const r = await client.fetchOpenFiscal("TotalProjectCost", { FSCL_YY: YEAR });
    expect(r.totalCount).toBeGreaterThan(0);
    console.log(`총사업비: ${r.totalCount}건`);
  }, 20_000);

  it("LevyingAmount — 부담금운용현황", async () => {
    const r = await client.fetchOpenFiscal("LevyingAmount", { OJ_YY: YEAR });
    expect(r.totalCount).toBeGreaterThan(0);
    console.log(`부담금: ${r.totalCount}건`);
  }, 20_000);
});
