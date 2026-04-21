// tests/unit/cache.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createCache, buildCacheKey } from "../../src/api/cache.js";

describe("createCache", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("저장한 데이터를 조회한다", () => {
    const cache = createCache({ enabled: true });
    cache.set("k1", { v: 1 }, 60);
    expect(cache.get<{ v: number }>("k1")).toEqual({ v: 1 });
  });

  it("존재하지 않는 키는 undefined를 반환한다", () => {
    const cache = createCache({ enabled: true });
    expect(cache.get("missing")).toBeUndefined();
  });

  it("TTL이 지나면 undefined를 반환한다", () => {
    const cache = createCache({ enabled: true });
    cache.set("k1", "data", 10);
    vi.advanceTimersByTime(11_000);
    expect(cache.get("k1")).toBeUndefined();
  });

  it("enabled=false이면 항상 undefined를 반환한다", () => {
    const cache = createCache({ enabled: false });
    cache.set("k1", "data", 60);
    expect(cache.get("k1")).toBeUndefined();
  });

  it("invalidate 후 해당 키는 undefined를 반환한다", () => {
    const cache = createCache({ enabled: true });
    cache.set("k1", "data", 60);
    cache.invalidate("k1");
    expect(cache.get("k1")).toBeUndefined();
  });
});

describe("buildCacheKey", () => {
  it("파트들을 콜론으로 연결한다", () => {
    expect(buildCacheKey(["openfiscal", "FSCMINISTRY", "2024"])).toBe("openfiscal:FSCMINISTRY:2024");
  });

  it("undefined 파트는 제외한다", () => {
    expect(buildCacheKey(["openfiscal", undefined, "FSCMINISTRY"])).toBe("openfiscal:FSCMINISTRY");
  });

  it("숫자 0은 제외하지 않는다", () => {
    expect(buildCacheKey(["bills", 0])).toBe("bills:0");
  });
});
