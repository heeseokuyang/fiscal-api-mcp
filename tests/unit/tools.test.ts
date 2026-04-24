// tests/unit/tools.test.ts
// 카탈로그 구조 및 검색 기능 단위 테스트

import { describe, it, expect } from "vitest";
import { FISCAL_CATALOG, searchCatalog } from "../../src/api/catalog.js";

describe("카탈로그 구조 검증", () => {
  it("157개 API가 등록되어 있다", () => {
    expect(FISCAL_CATALOG.length).toBe(157);
  });

  it("모든 항목에 code와 name이 있다", () => {
    for (const entry of FISCAL_CATALOG) {
      expect(entry.code, `${entry.code} - code 누락`).toBeTruthy();
      expect(entry.name, `${entry.code} - name 누락`).toBeTruthy();
    }
  });

  it("모든 항목의 category가 유효하다", () => {
    const valid = ["budget", "settlement", "execution", "stats", "project", "levy"];
    for (const entry of FISCAL_CATALOG) {
      expect(valid, `${entry.code} - 잘못된 category: ${entry.category}`).toContain(entry.category);
    }
  });

  it("code 중복이 없다", () => {
    const codes = FISCAL_CATALOG.map(e => e.code);
    const unique = new Set(codes);
    expect(unique.size).toBe(codes.length);
  });

  it("모든 카테고리에 최소 1개 이상의 API가 있다", () => {
    const categories = ["budget", "settlement", "execution", "stats", "project", "levy"];
    for (const cat of categories) {
      const count = FISCAL_CATALOG.filter(e => e.category === cat).length;
      expect(count, `${cat} 카테고리에 API 없음`).toBeGreaterThan(0);
    }
  });
});

describe("fiscal_search 검색 기능", () => {
  it("키워드 없이 호출하면 전체 157개 반환", () => {
    const results = searchCatalog({});
    expect(results.length).toBe(157);
  });

  it("keyword='국가채무' 검색 시 관련 API 반환", () => {
    const results = searchCatalog({ keyword: "국가채무" });
    expect(results.length).toBeGreaterThan(0);
    console.log(`'국가채무' 검색결과: ${results.map(r => r.name).join(", ")}`);
  });

  it("category='budget' 필터 시 예산 API만 반환", () => {
    const results = searchCatalog({ category: "budget" });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every(r => r.category === "budget")).toBe(true);
  });

  it("category='stats' 필터 시 통계 API만 반환", () => {
    const results = searchCatalog({ category: "stats" });
    expect(results.every(r => r.category === "stats")).toBe(true);
  });

  it("존재하지 않는 키워드 검색 시 빈 배열 반환", () => {
    const results = searchCatalog({ keyword: "없는키워드xyz999" });
    expect(results).toEqual([]);
  });

  it("keyword + category 복합 검색", () => {
    const results = searchCatalog({ keyword: "예산", category: "budget" });
    expect(results.every(r => r.category === "budget")).toBe(true);
  });
});
