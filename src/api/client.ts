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
  "INFO-200": "해당하는 데이터가 없습니다.",
  "INFO-300": "관리자에 의해 인증키 사용이 제한되었습니다.",
  "ERROR-290": "인증키가 유효하지 않습니다.",
  "ERROR-300": "필수 값이 누락되어 있습니다.",
  "ERROR-310": "해당하는 서비스를 찾을 수 없습니다.",
  "ERROR-333": "요청위치 값의 타입이 유효하지 않습니다.",
  "ERROR-336": "데이터 요청은 한번에 최대 1,000건을 넘을 수 없습니다.",
  "ERROR-337": "일별 트래픽 제한을 넘은 호출입니다.",
  "ERROR-500": "서버 오류입니다.",
  "ERROR-600": "데이터베이스 연결 오류입니다.",
  "ERROR-601": "SQL 문장 오류입니다.",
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
      const rawText = await res.text();
      const data = JSON.parse(JSON.parse(rawText)) as OpenFiscalRawResponse;

      if (!(apiCode in data)) {
        const flat = data as unknown as { RESULT?: { CODE: string; MESSAGE: string } };
        const code = flat.RESULT?.CODE ?? "UNKNOWN";
        const msg = flat.RESULT?.MESSAGE ?? "알 수 없는 오류";
        const known = OPENFISCAL_ERROR_CODES[code];
        throw new Error(known ?? msg);
      }

      const [headBlock, rowBlock] = data[apiCode];
      const resultCode = headBlock.head[1].RESULT.CODE;
      const resultMessage = headBlock.head[1].RESULT.MESSAGE;

      if (resultCode !== "INFO-000") {
        const known = OPENFISCAL_ERROR_CODES[resultCode];
        throw new Error(known ?? resultMessage);
      }

      const result: FiscalApiResult = {
        totalCount: headBlock.head[0].list_total_count,
        rows: rowBlock.row ? [...rowBlock.row] : [],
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
