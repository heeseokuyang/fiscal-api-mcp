// src/api/client.ts
import {
  type AppConfig,
  FISCAL_API_BASE_URLS,
} from "../config.js";
import { createCache, buildCacheKey } from "./cache.js";
import { parseDataGoKrXml } from "./xml-parser.js";

export interface FiscalApiResult {
  readonly totalCount: number;
  readonly rows: Record<string, unknown>[];
}

interface OpenFiscalRawResponse {
  readonly [apiCode: string]: readonly [
    {
      readonly head: readonly [
        { readonly list_total_count: number },
        { readonly RESULT: { readonly CODE: string; readonly MESSAGE: string } },
      ];
    },
    { readonly row: readonly Record<string, unknown>[] },
  ];
}

const OPENFISCAL_ERROR_CODES: Record<string, string> = {
  "INFO-000": "정상 처리",
  "INFO-100": "인증키가 입력되지 않았습니다.",
  "INFO-200": "유효하지 않은 인증키입니다.",
  "INFO-300": "요청 제한 횟수를 초과했습니다.",
  "ERROR-300": "필수 파라미터가 누락되었습니다.",
  "ERROR-500": "서버 내부 오류가 발생했습니다.",
  "DATA-000": "해당 조건의 데이터가 없습니다.",
};

export function createFiscalClient(config: AppConfig) {
  const cache = createCache(config.cache);
  const inflight = new Map<string, Promise<FiscalApiResult>>();

  async function fetchOpenFiscal(
    apiCode: string,
    params: Record<string, string | number>,
  ): Promise<FiscalApiResult> {
    const cacheKey = buildCacheKey(["openfiscal", apiCode, ...Object.entries(params).flat().map(String)]);
    const cached = cache.get<FiscalApiResult>(cacheKey);
    if (cached) return cached;

    if (inflight.has(cacheKey)) return inflight.get(cacheKey)!;

    const promise = (async (): Promise<FiscalApiResult> => {
      const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), KEY: config.apiKeys.openfiscalApiKey, Type: "json", pSize: String(config.maxPageSize) });
      const url = `${FISCAL_API_BASE_URLS.openFiscal}/${apiCode}?${qs.toString()}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
      const data = await res.json() as OpenFiscalRawResponse;

      const [headBlock, rowBlock] = data[apiCode];
      const resultCode = headBlock.head[1].RESULT.CODE;
      const resultMessage = headBlock.head[1].RESULT.MESSAGE;

      if (resultCode !== "INFO-000") {
        const known = OPENFISCAL_ERROR_CODES[resultCode];
        throw new Error(known ?? resultMessage);
      }

      const result: FiscalApiResult = {
        totalCount: headBlock.head[0].list_total_count,
        rows: [...rowBlock.row],
      };

      const ttl = config.cache.ttlExecution;
      cache.set(cacheKey, result, ttl);
      return result;
    })();

    inflight.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      inflight.delete(cacheKey);
    }
  }

  async function fetchDataGoKr(
    serviceCode: string,
    params: Record<string, string | number>,
  ): Promise<FiscalApiResult> {
    if (!config.apiKeys.dataGoKrApiKey) {
      throw new Error("DATAGOKR_API_KEY가 설정되지 않았습니다.");
    }
    const dataGoKrApiKey = config.apiKeys.dataGoKrApiKey;
    const cacheKey = buildCacheKey(["datagokr", serviceCode, ...Object.entries(params).flat().map(String)]);
    const cached = cache.get<FiscalApiResult>(cacheKey);
    if (cached) return cached;

    if (inflight.has(cacheKey)) return inflight.get(cacheKey)!;

    const promise = (async (): Promise<FiscalApiResult> => {
      const qs = new URLSearchParams({
        ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
        serviceKey: dataGoKrApiKey,
        numOfRows: String(config.maxPageSize),
      });
      const url = `${FISCAL_API_BASE_URLS.dataGoKr}/${serviceCode}?${qs.toString()}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
      const xml = await res.text();
      const result = parseDataGoKrXml(xml);
      cache.set(cacheKey, result, config.cache.ttlBudget);
      return result;
    })();

    inflight.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      inflight.delete(cacheKey);
    }
  }

  async function fetchNaboStats(
    statCode: string,
    params: Record<string, string | number>,
  ): Promise<FiscalApiResult> {
    if (!config.apiKeys.nabostatsApiKey) {
      throw new Error("NABOSTATS_API_KEY가 설정되지 않았습니다.");
    }
    const nabostatsApiKey = config.apiKeys.nabostatsApiKey;
    const cacheKey = buildCacheKey(["nabostats", statCode, ...Object.entries(params).flat().map(String)]);
    const cached = cache.get<FiscalApiResult>(cacheKey);
    if (cached) return cached;

    if (inflight.has(cacheKey)) return inflight.get(cacheKey)!;

    const promise = (async (): Promise<FiscalApiResult> => {
      const qs = new URLSearchParams({
        ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
        apiKey: nabostatsApiKey,
      });
      const url = `${FISCAL_API_BASE_URLS.naboStats}/${statCode}?${qs.toString()}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
      const data = await res.json() as { totalCount?: number; data?: Record<string, unknown>[] };
      const result: FiscalApiResult = {
        totalCount: data.totalCount ?? data.data?.length ?? 0,
        rows: data.data ?? [],
      };
      cache.set(cacheKey, result, config.cache.ttlBudget);
      return result;
    })();

    inflight.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      inflight.delete(cacheKey);
    }
  }

  return { fetchOpenFiscal, fetchDataGoKr, fetchNaboStats };
}
