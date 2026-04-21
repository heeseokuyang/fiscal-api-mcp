// src/api/catalog.ts

export type FiscalCategory = "budget" | "settlement" | "performance" | "stats" | "other";
export type FiscalSource = "openfiscal" | "datagokr" | "nabostats";

export interface CatalogEntry {
  readonly code: string;
  readonly name: string;
  readonly category: FiscalCategory;
  readonly source: FiscalSource;
  readonly description: string;
}

export const FISCAL_CATALOG: readonly CatalogEntry[] = [
  // ── openfiscaldata.go.kr ──────────────────────────────────
  {
    code: "FSCPGMBUDGET",
    name: "재정사업별 예산 시계열",
    category: "budget",
    source: "openfiscal",
    description: "재정사업별 연도별 예산 현황. program_code로 fiscal_program 체이닝 가능",
  },
  {
    code: "FSCPGMEXEC",
    name: "재정사업 집행실적",
    category: "performance",
    source: "openfiscal",
    description: "재정사업별 예산 집행 실적. 배정액·집행액·불용액 포함",
  },
  {
    code: "FSCREVENUE",
    name: "세입 결산",
    category: "settlement",
    source: "openfiscal",
    description: "연도별 세입 결산 현황. 국세·세외수입·지방교부세 포함",
  },
  {
    code: "FSCEXPEND",
    name: "세출 결산",
    category: "settlement",
    source: "openfiscal",
    description: "연도별 세출 결산 현황. 부처별·분야별 집행 결과",
  },
  {
    code: "FSCMINISTRY",
    name: "부처별 재정현황",
    category: "budget",
    source: "openfiscal",
    description: "부처별 예산 및 집행 현황. ministry_code 확보용",
  },
  {
    code: "FSCINCOME",
    name: "재정수입구조",
    category: "budget",
    source: "openfiscal",
    description: "국세·세외수입 등 재정수입 구조 분석",
  },
  {
    code: "FSCPIF",
    name: "민간투자사업 현황",
    category: "other",
    source: "openfiscal",
    description: "BTO·BTL 방식 민간투자사업 현황 및 재정부담",
  },
  {
    code: "FSCFUND",
    name: "기금 현황",
    category: "budget",
    source: "openfiscal",
    description: "국가 기금별 조성·운용 현황",
  },
  {
    code: "FSCDEBT",
    name: "국가채무 현황",
    category: "stats",
    source: "openfiscal",
    description: "국가채무 규모 및 GDP 대비 비율",
  },
  // ── data.go.kr ───────────────────────────────────────────
  {
    code: "1741000/getOddiSectorAnnualBudgetPrgsInfoInqireService",
    name: "분야별 예산현황",
    category: "budget",
    source: "datagokr",
    description: "기획재정부 제공 분야별 연도별 예산 현황. 교육·국방·복지 등",
  },
  {
    code: "1741000/getOddiOrgnztAnnualBudgetPrgsInfoInqireService",
    name: "부처별 예산현황",
    category: "budget",
    source: "datagokr",
    description: "기획재정부 제공 부처별 연도별 예산 현황",
  },
  {
    code: "1741000/getOddiDetailBizAnnualBudgetPrgsInfoInqireService",
    name: "세출 세부사업 예산",
    category: "budget",
    source: "datagokr",
    description: "세부사업 단위 예산 현황. program_code와 연계 가능",
  },
  // ── nabostats.go.kr ──────────────────────────────────────
  {
    code: "NABO_FISCAL_TOTAL",
    name: "재정총량 통계",
    category: "stats",
    source: "nabostats",
    description: "국회예산정책처 재정총량 통계. 총수입·총지출·통합재정수지",
  },
  {
    code: "NABO_TAX_BURDEN",
    name: "조세부담률",
    category: "stats",
    source: "nabostats",
    description: "국회예산정책처 조세부담률 및 국민부담률 통계",
  },
  {
    code: "NABO_NATIONAL_DEBT",
    name: "국가채무",
    category: "stats",
    source: "nabostats",
    description: "국회예산정책처 국가채무 통계. GDP 대비 비율 포함",
  },
];

export function searchCatalog(opts: {
  keyword?: string;
  category?: FiscalCategory;
  source?: FiscalSource;
}): readonly CatalogEntry[] {
  return FISCAL_CATALOG.filter((entry) => {
    if (opts.category && entry.category !== opts.category) return false;
    if (opts.source && entry.source !== opts.source) return false;
    if (opts.keyword) {
      const lower = opts.keyword.toLowerCase();
      return (
        entry.name.toLowerCase().includes(lower) ||
        entry.description.toLowerCase().includes(lower)
      );
    }
    return true;
  });
}
