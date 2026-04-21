// tests/unit/client.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFiscalClient } from "../../src/api/client.js";
import { loadConfig } from "../../src/config.js";

describe("createFiscalClient", () => {
  beforeEach(() => {
    process.env.OPENFISCAL_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn());
  });

  it("fetchOpenFiscal이 올바른 URL을 호출한다", async () => {
    const mockResponse = {
      ok: true,
      json: async () => ({
        FSCMINISTRY: [
          {
            head: [
              { list_total_count: 1 },
              { RESULT: { CODE: "INFO-000", MESSAGE: "정상 처리" } },
            ],
          },
          { row: [{ MINISTRY_NM: "기획재정부" }] },
        ],
      }),
    };
    vi.mocked(fetch).mockResolvedValue(mockResponse as Response);

    const config = loadConfig();
    const client = createFiscalClient(config);
    const result = await client.fetchOpenFiscal("FSCMINISTRY", {});

    expect(result.totalCount).toBe(1);
    expect(result.rows[0]).toMatchObject({ MINISTRY_NM: "기획재정부" });

    const calledUrl = vi.mocked(fetch).mock.calls[0][0] as string;
    expect(calledUrl).toContain("openfiscaldata.go.kr");
    expect(calledUrl).toContain("FSCMINISTRY");
    expect(calledUrl).toContain("test-key");
  });

  it("API가 INFO-000 이외 코드를 반환하면 에러를 던진다", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        FSCMINISTRY: [
          {
            head: [
              { list_total_count: 0 },
              { RESULT: { CODE: "INFO-200", MESSAGE: "유효하지 않은 인증키" } },
            ],
          },
          { row: [] },
        ],
      }),
    } as Response);

    const config = loadConfig();
    const client = createFiscalClient(config);
    await expect(client.fetchOpenFiscal("FSCMINISTRY", {})).rejects.toThrow("유효하지 않은 인증키입니다.");
  });
});
