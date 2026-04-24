// tests/integration/openfiscal.test.ts
// 열린재정 API 전체 15개 실제 호출 통합 테스트

import { describe, it, expect } from "vitest";
import { loadConfig } from "../../src/config.js";
import { createFiscalClient } from "../../src/api/client.js";

const config = loadConfig();
const client = createFiscalClient(config);
const YEAR = 2024;

describe("열린재정 API 통합 테스트 (15개)", () => {

  // ── 예산 (2개) ─────────────────────────────────────────────
  it("1. ExpenditureBudgetInit5 — 세부사업 본예산편성현황", async () => {
    const result = await client.fetchOpenFiscal("ExpenditureBudgetInit5", { FSCL_YY: YEAR, OFFC_NM: "교육부" });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  it("2. ExpenditureBudgetAdd7 — 세출 세부사업 추경예산편성현황", async () => {
    const result = await client.fetchOpenFiscal("ExpenditureBudgetAdd7", { FSCL_YY: YEAR, SBUDG_DGR: 1, OFFC_NM: "교육부" });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  // ── 결산 (4개) ─────────────────────────────────────────────
  it("3. RevenuesSettled — 세입/수입 결산", async () => {
    const result = await client.fetchOpenFiscal("RevenuesSettled", { FSCL_YY: YEAR - 1 });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  it("4. ExpendituresSettlement — 세출/지출 결산", async () => {
    const result = await client.fetchOpenFiscal("ExpendituresSettlement", { FSCL_YY: YEAR - 1, OFFC_NM: "교육부" });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  it("5. DepartRevenExpenSettle — 소관별 세입/세출 결산", async () => {
    const result = await client.fetchOpenFiscal("DepartRevenExpenSettle", { FSCL_YY: YEAR - 1 });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  it("6. ClosingFundRevenuesExpenses — 기금별 수입/지출 결산", async () => {
    const result = await client.fetchOpenFiscal("ClosingFundRevenuesExpenses", { FSCL_YY: YEAR - 1 });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  // ── 집행 (1개) ─────────────────────────────────────────────
  it("7. VWFOEM — 월별 지출집행상황 (소관코드 필수)", async () => {
    // OFFC_CD는 DepartRevenExpenSettle에서 획득 — 교육부: 1300000
    const result = await client.fetchOpenFiscal("VWFOEM", { OFFC_CD: "1300000", FSCL_YY: YEAR });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  // ── 총사업비 (1개) ─────────────────────────────────────────
  it("8. TotalProjectCost — 총사업비현황", async () => {
    const result = await client.fetchOpenFiscal("TotalProjectCost", { FSCL_YY: YEAR });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  // ── 부담금 (1개) ───────────────────────────────────────────
  it("9. LevyingAmount — 부담금운용현황", async () => {
    const result = await client.fetchOpenFiscal("LevyingAmount", { OJ_YY: YEAR });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  // ── 재정통계 (6개) ─────────────────────────────────────────
  it("10. OPFI156 — 재정수입구조", async () => {
    const result = await client.fetchOpenFiscal("OPFI156", { ACNT_YR: YEAR });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  it("11. OPFI152 — 성질별 국가채무추이", async () => {
    const result = await client.fetchOpenFiscal("OPFI152", { ACNT_YR: YEAR });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  it("12. OPFI141 — 조세부담률 및 국민부담률추이", async () => {
    const result = await client.fetchOpenFiscal("OPFI141", { ACNT_YR: YEAR });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  it("13. OPFI171 — 재정지출추이", async () => {
    const result = await client.fetchOpenFiscal("OPFI171", { ACNT_YR: YEAR });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  it("14. OPFI165 — 12대 분야별 총지출", async () => {
    const result = await client.fetchOpenFiscal("OPFI165", { ACNT_YR: YEAR });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);

  it("15. OPFI172 — 분야별 프로그램 예산", async () => {
    const result = await client.fetchOpenFiscal("OPFI172", { ACNT_YR: YEAR });
    expect(result.totalCount).toBeGreaterThan(0);
    console.log(`총 ${result.totalCount}건`);
  }, 20_000);
});
