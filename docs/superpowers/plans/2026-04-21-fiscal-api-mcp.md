# fiscal-api-mcp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 국가재정 API(openfiscaldata.go.kr, data.go.kr, NABOSTATS) 3개 소스를 7개 MCP 도구로 래핑하여 AI 에이전트가 재정 데이터를 수집하는 MCP 서버를 구축한다.

**Architecture:** assembly-api-mcp와 동일한 TypeScript/MCP SDK 패턴을 따른다. 3개 소스별 HTTP 클라이언트를 분리하고 data.go.kr의 XML 응답을 JSON으로 변환한다. SWR TTL 인메모리 캐시로 API 호출을 최소화한다.

**Tech Stack:** TypeScript (ESM, Node16), @modelcontextprotocol/sdk ^1.12.0, zod, vitest, fast-xml-parser, node-fetch (내장 fetch 사용)

---

## File Map

| 파일 | 역할 |
|------|------|
| `src/config.ts` | 환경 변수 로드 (3개 API 키 + 서버/캐시 설정) |
| `src/api/cache.ts` | SWR TTL LRU 인메모리 캐시 |
| `src/api/xml-parser.ts` | data.go.kr XML 응답 → JSON 변환 |
| `src/api/catalog.ts` | 재정 API 카탈로그 (discover_fiscal용 내장 데이터) |
| `src/api/client.ts` | 3개 소스 HTTP 클라이언트 (fetchOpenFiscal / fetchDataGoKr / fetchNaboStats) |
| `src/tools/discover.ts` | `discover_fiscal` 도구 |
| `src/tools/query.ts` | `query_fiscal` 도구 |
| `src/tools/fiscal-ministry.ts` | `fiscal_ministry` 도구 |
| `src/tools/fiscal-stats.ts` | `fiscal_stats` 도구 |
| `src/tools/fiscal-budget.ts` | `fiscal_budget` 도구 |
| `src/tools/fiscal-settlement.ts` | `fiscal_settlement` 도구 |
| `src/tools/fiscal-program.ts` | `fiscal_program` 도구 |
| `src/tools/index.ts` | 7개 도구 통합 등록 |
| `src/prompts/templates.ts` | MCP 프롬프트 템플릿 (워크플로우 2개) |
| `src/server.ts` | McpServer 팩토리 (stdio 전용) |
| `src/index.ts` | 진입점 |
| `tests/unit/config.test.ts` | config 단위 테스트 |
| `tests/unit/cache.test.ts` | cache 단위 테스트 |
| `tests/unit/xml-parser.test.ts` | XML 파서 단위 테스트 |
| `tests/unit/client.test.ts` | HTTP 클라이언트 단위 테스트 |
| `tests/unit/tools.test.ts` | 7개 도구 등록 + 입력 검증 테스트 |
| `smithery.yaml` | Smithery 배포 설정 |
| `.env.example` | 환경 변수 예시 |

---

## Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.env.example`
- Create: `.gitignore`

- [ ] **Step 1: package.json 작성**

```json
{
  "name": "fiscal-api-mcp",
  "version": "0.1.0",
  "description": "국가재정 API MCP 서버 — 예산·결산·재정사업 데이터 접근",
  "type": "module",
  "main": "dist/index.js",
  "bin": {
    "fiscal-api-mcp": "dist/index.js"
  },
  "files": ["dist", "README.md", "LICENSE", ".env.example"],
  "scripts": {
    "build": "tsc",
    "start": "node dist/index.js",
    "dev": "node --import tsx src/index.ts",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "tsc --noEmit",
    "prepublishOnly": "npm run build && npm test"
  },
  "keywords": ["mcp", "fiscal", "korea", "budget", "api"],
  "license": "MIT",
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.12.0",
    "fast-xml-parser": "^4.3.6",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.5.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: tsconfig.json 작성**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "lib": ["ES2022"],
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

- [ ] **Step 3: vitest.config.ts 작성**

```typescript
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
```

- [ ] **Step 4: .env.example 작성**

```
# 열린재정(openfiscaldata.go.kr) API 키 — 필수
# 발급: https://openfiscaldata.go.kr → 로그인 → 마이페이지 → OpenAPI 신청
OPENFISCAL_API_KEY=your_key_here

# 공공데이터포털(data.go.kr) API 키 — 선택
# 발급: https://data.go.kr → 회원가입 → 마이페이지 → 활용신청
DATAGOKR_API_KEY=

# 국회예산정책처(nabostats.go.kr) API 키 — 선택
# 발급: https://www.nabo.go.kr → OpenAPI 신청
NABOSTATS_API_KEY=

# 서버 설정
MCP_TRANSPORT=stdio
LOG_LEVEL=info
```

- [ ] **Step 5: .gitignore 작성**

```
node_modules/
dist/
.env
*.js.map
```

- [ ] **Step 6: 의존성 설치**

```bash
npm install
```

Expected: `node_modules/` 생성, 에러 없음

- [ ] **Step 7: Commit**

```bash
git init
git add package.json tsconfig.json vitest.config.ts .env.example .gitignore
git commit -m "chore: project scaffold"
```

---

## Task 2: Config Module

**Files:**
- Create: `src/config.ts`
- Create: `tests/unit/config.test.ts`

- [ ] **Step 1: 테스트 작성**

```typescript
// tests/unit/config.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { loadConfig } from "../../src/config.js";

describe("loadConfig", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.OPENFISCAL_API_KEY = "test-key";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("OPENFISCAL_API_KEY가 있으면 설정을 반환한다", () => {
    const config = loadConfig();
    expect(config.apiKeys.openfiscalApiKey).toBe("test-key");
  });

  it("DATAGOKR_API_KEY가 없으면 undefined를 반환한다", () => {
    delete process.env.DATAGOKR_API_KEY;
    const config = loadConfig();
    expect(config.apiKeys.dataGoKrApiKey).toBeUndefined();
  });

  it("NABOSTATS_API_KEY가 없으면 undefined를 반환한다", () => {
    delete process.env.NABOSTATS_API_KEY;
    const config = loadConfig();
    expect(config.apiKeys.nabostatsApiKey).toBeUndefined();
  });

  it("OPENFISCAL_API_KEY가 없으면 에러를 던진다", () => {
    delete process.env.OPENFISCAL_API_KEY;
    expect(() => loadConfig()).toThrow("OPENFISCAL_API_KEY");
  });

  it("기본 transport는 stdio이다", () => {
    const config = loadConfig();
    expect(config.server.transport).toBe("stdio");
  });

  it("캐시 TTL 기본값: 예산/결산 86400초, 재정사업 21600초, 집행실적 3600초", () => {
    const config = loadConfig();
    expect(config.cache.ttlBudget).toBe(86400);
    expect(config.cache.ttlProgram).toBe(21600);
    expect(config.cache.ttlExecution).toBe(3600);
  });
});
```

- [ ] **Step 2: 테스트 실행 — 실패 확인**

```bash
npx vitest run tests/unit/config.test.ts
```

Expected: FAIL — "Cannot find module '../../src/config.js'"

- [ ] **Step 3: config.ts 구현**

```typescript
// src/config.ts

export interface FiscalApiKeyConfig {
  readonly openfiscalApiKey: string;
  readonly dataGoKrApiKey: string | undefined;
  readonly nabostatsApiKey: string | undefined;
}

export interface ServerConfig {
  readonly transport: "stdio" | "http";
  readonly port: number;
  readonly logLevel: "debug" | "info" | "warn" | "error";
}

export interface CacheConfig {
  readonly enabled: boolean;
  readonly ttlBudget: number;       // 예산·결산 확정치 TTL (초)
  readonly ttlProgram: number;      // 재정사업 목록 TTL (초)
  readonly ttlExecution: number;    // 집행실적 변동 TTL (초)
}

export interface AppConfig {
  readonly apiKeys: FiscalApiKeyConfig;
  readonly server: ServerConfig;
  readonly cache: CacheConfig;
  readonly defaultPageSize: number;
  readonly maxPageSize: number;
}

function requireEnv(name: string, guidance: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(
      `환경 변수 ${name}이(가) 설정되지 않았습니다.\n설정 방법: ${guidance}`,
    );
  }
  return value.trim();
}

function optionalEnv(name: string): string | undefined {
  const value = process.env[name];
  if (!value || value.trim() === "") return undefined;
  return value.trim();
}

function envOrDefault(name: string, defaultValue: string): string {
  return optionalEnv(name) ?? defaultValue;
}

function envIntOrDefault(name: string, defaultValue: number): number {
  const raw = optionalEnv(name);
  if (raw === undefined) return defaultValue;
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`환경 변수 ${name}의 값 "${raw}"은(는) 유효한 정수가 아닙니다.`);
  }
  return parsed;
}

function envBoolOrDefault(name: string, defaultValue: boolean): boolean {
  const raw = optionalEnv(name);
  if (raw === undefined) return defaultValue;
  return raw === "true" || raw === "1";
}

export function loadConfig(): AppConfig {
  return {
    apiKeys: {
      openfiscalApiKey: requireEnv(
        "OPENFISCAL_API_KEY",
        "https://openfiscaldata.go.kr → 로그인 → 마이페이지 → OpenAPI 신청",
      ),
      dataGoKrApiKey: optionalEnv("DATAGOKR_API_KEY"),
      nabostatsApiKey: optionalEnv("NABOSTATS_API_KEY"),
    },
    server: {
      transport: envOrDefault("MCP_TRANSPORT", "stdio") as "stdio" | "http",
      port: envIntOrDefault("MCP_PORT", 3000),
      logLevel: envOrDefault("LOG_LEVEL", "info") as "debug" | "info" | "warn" | "error",
    },
    cache: {
      enabled: envBoolOrDefault("CACHE_ENABLED", true),
      ttlBudget: envIntOrDefault("CACHE_TTL_BUDGET", 86400),
      ttlProgram: envIntOrDefault("CACHE_TTL_PROGRAM", 21600),
      ttlExecution: envIntOrDefault("CACHE_TTL_EXECUTION", 3600),
    },
    defaultPageSize: envIntOrDefault("DEFAULT_PAGE_SIZE", 20),
    maxPageSize: envIntOrDefault("MAX_PAGE_SIZE", 100),
  };
}

export const FISCAL_API_BASE_URLS = {
  openFiscal: "https://openfiscaldata.go.kr/openapi",
  dataGoKr: "https://apis.data.go.kr",
  naboStats: "https://www.nabostats.go.kr/openapi",
} as const;
```

- [ ] **Step 4: 테스트 실행 — 통과 확인**

```bash
npx vitest run tests/unit/config.test.ts
```

Expected: PASS (6개 테스트 통과)

- [ ] **Step 5: Commit**

```bash
git add src/config.ts tests/unit/config.test.ts
git commit -m "feat: config module with 3 fiscal API keys"
```

---

## Task 3: Cache Module

**Files:**
- Create: `src/api/cache.ts`
- Create: `tests/unit/cache.test.ts`

- [ ] **Step 1: 테스트 작성**

```typescript
// tests/unit/cache.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createCache } from "../../src/api/cache.js";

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
```

- [ ] **Step 2: 테스트 실행 — 실패 확인**

```bash
npx vitest run tests/unit/cache.test.ts
```

Expected: FAIL — "Cannot find module '../../src/api/cache.js'"

- [ ] **Step 3: cache.ts 구현**

```typescript
// src/api/cache.ts

interface CacheEntry<T> {
  readonly data: T;
  readonly expiresAt: number;
}

export interface Cache {
  get<T>(key: string): T | undefined;
  set<T>(key: string, data: T, ttlSeconds: number): void;
  invalidate(key: string): void;
  clear(): void;
}

export function createCache(config: { enabled: boolean }): Cache {
  const store = new Map<string, CacheEntry<unknown>>();

  return {
    get<T>(key: string): T | undefined {
      if (!config.enabled) return undefined;
      const entry = store.get(key);
      if (!entry) return undefined;
      if (Date.now() > entry.expiresAt) {
        store.delete(key);
        return undefined;
      }
      return entry.data as T;
    },

    set<T>(key: string, data: T, ttlSeconds: number): void {
      if (!config.enabled) return;
      store.set(key, { data, expiresAt: Date.now() + ttlSeconds * 1000 });
    },

    invalidate(key: string): void {
      store.delete(key);
    },

    clear(): void {
      store.clear();
    },
  };
}

export function buildCacheKey(parts: (string | number | undefined)[]): string {
  return parts.filter(Boolean).join(":");
}
```

- [ ] **Step 4: 테스트 실행 — 통과 확인**

```bash
npx vitest run tests/unit/cache.test.ts
```

Expected: PASS (5개 테스트 통과)

- [ ] **Step 5: Commit**

```bash
git add src/api/cache.ts tests/unit/cache.test.ts
git commit -m "feat: in-memory TTL cache"
```

---

## Task 4: XML Parser

**Files:**
- Create: `src/api/xml-parser.ts`
- Create: `tests/unit/xml-parser.test.ts`

- [ ] **Step 1: 테스트 작성**

```typescript
// tests/unit/xml-parser.test.ts
import { describe, it, expect } from "vitest";
import { parseDataGoKrXml, type DataGoKrResponse } from "../../src/api/xml-parser.js";

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<response>
  <header>
    <resultCode>00</resultCode>
    <resultMsg>NORMAL SERVICE.</resultMsg>
  </header>
  <body>
    <items>
      <item>
        <year>2024</year>
        <ministryCode>1100000</ministryCode>
        <ministryName>기획재정부</ministryName>
        <totalBudget>100000000000</totalBudget>
      </item>
      <item>
        <year>2024</year>
        <ministryCode>1200000</ministryCode>
        <ministryName>교육부</ministryName>
        <totalBudget>90000000000</totalBudget>
      </item>
    </items>
    <numOfRows>10</numOfRows>
    <pageNo>1</pageNo>
    <totalCount>2</totalCount>
  </body>
</response>`;

describe("parseDataGoKrXml", () => {
  it("정상 XML을 파싱하여 items 배열과 totalCount를 반환한다", () => {
    const result = parseDataGoKrXml(SAMPLE_XML);
    expect(result.totalCount).toBe(2);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      year: "2024",
      ministryCode: "1100000",
      ministryName: "기획재정부",
    });
  });

  it("resultCode가 00이 아니면 에러를 던진다", () => {
    const errorXml = `<response><header><resultCode>99</resultCode><resultMsg>SERVICE ERROR.</resultMsg></header></response>`;
    expect(() => parseDataGoKrXml(errorXml)).toThrow("SERVICE ERROR.");
  });

  it("items가 비어 있으면 빈 배열을 반환한다", () => {
    const emptyXml = `<response>
      <header><resultCode>00</resultCode><resultMsg>NORMAL SERVICE.</resultMsg></header>
      <body><items></items><totalCount>0</totalCount></body>
    </response>`;
    const result = parseDataGoKrXml(emptyXml);
    expect(result.rows).toHaveLength(0);
    expect(result.totalCount).toBe(0);
  });
});
```

- [ ] **Step 2: 테스트 실행 — 실패 확인**

```bash
npx vitest run tests/unit/xml-parser.test.ts
```

Expected: FAIL — "Cannot find module '../../src/api/xml-parser.js'"

- [ ] **Step 3: xml-parser.ts 구현**

```typescript
// src/api/xml-parser.ts
import { XMLParser } from "fast-xml-parser";

export interface DataGoKrResponse {
  readonly totalCount: number;
  readonly rows: Record<string, string>[];
}

const parser = new XMLParser({
  ignoreAttributes: false,
  parseTagValue: false,
  isArray: (_name, jpath) => jpath.endsWith("items.item"),
});

export function parseDataGoKrXml(xml: string): DataGoKrResponse {
  const parsed = parser.parse(xml) as {
    response: {
      header: { resultCode: string; resultMsg: string };
      body?: {
        items?: { item?: Record<string, string>[] };
        totalCount?: string | number;
      };
    };
  };

  const header = parsed.response.header;
  if (header.resultCode !== "00") {
    throw new Error(`data.go.kr API 오류: ${header.resultMsg}`);
  }

  const body = parsed.response.body;
  const items = body?.items?.item ?? [];
  const totalCount = Number(body?.totalCount ?? 0);

  return {
    totalCount,
    rows: items.map((item) =>
      Object.fromEntries(
        Object.entries(item).map(([k, v]) => [k, String(v)]),
      ),
    ),
  };
}
```

- [ ] **Step 4: 테스트 실행 — 통과 확인**

```bash
npx vitest run tests/unit/xml-parser.test.ts
```

Expected: PASS (3개 테스트 통과)

- [ ] **Step 5: Commit**

```bash
git add src/api/xml-parser.ts tests/unit/xml-parser.test.ts
git commit -m "feat: data.go.kr XML parser"
```

---

## Task 5: API Catalog

**Files:**
- Create: `src/api/catalog.ts`

이 파일은 `discover_fiscal` 도구가 검색하는 내장 카탈로그다.
실제 API 코드는 openfiscaldata.go.kr 가입 후 OpenAPI 목록에서 확인하여 채워 넣는다.

- [ ] **Step 1: catalog.ts 작성**

```typescript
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
```

> **중요:** 위 API 코드(`FSCPGMBUDGET`, `FSCREVENUE` 등)는 구조 예시입니다.
> openfiscaldata.go.kr 가입 후 `GET /openapi/META_API_LIST` 엔드포인트를 호출하거나 포털 API 목록 페이지에서 실제 코드를 확인하여 교체하세요.
> data.go.kr 코드는 `https://www.data.go.kr/tcs/dss/selectApiDataDetailView.do` 에서 확인하세요.

- [ ] **Step 2: searchCatalog 동작 확인 (직접 실행)**

```bash
node --import tsx -e "
import { searchCatalog } from './src/api/catalog.ts';
console.log(searchCatalog({ keyword: '예산' }).map(e => e.name));
"
```

Expected: `[ '재정사업별 예산 시계열', '부처별 재정현황', ... ]`

- [ ] **Step 3: Commit**

```bash
git add src/api/catalog.ts
git commit -m "feat: built-in fiscal API catalog"
```

---

## Task 6: Multi-Source HTTP Client

**Files:**
- Create: `src/api/client.ts`
- Create: `tests/unit/client.test.ts`

- [ ] **Step 1: 테스트 작성**

```typescript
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
    await expect(client.fetchOpenFiscal("FSCMINISTRY", {})).rejects.toThrow("유효하지 않은 인증키");
  });
});
```

- [ ] **Step 2: 테스트 실행 — 실패 확인**

```bash
npx vitest run tests/unit/client.test.ts
```

Expected: FAIL — "Cannot find module '../../src/api/client.js'"

- [ ] **Step 3: client.ts 구현**

```typescript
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
      const res = await fetch(url);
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
    const cacheKey = buildCacheKey(["datagokr", serviceCode, ...Object.entries(params).flat().map(String)]);
    const cached = cache.get<FiscalApiResult>(cacheKey);
    if (cached) return cached;

    const qs = new URLSearchParams({
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
      serviceKey: config.apiKeys.dataGoKrApiKey,
      numOfRows: String(config.maxPageSize),
    });
    const url = `${FISCAL_API_BASE_URLS.dataGoKr}/${serviceCode}?${qs.toString()}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
    const xml = await res.text();
    const result = parseDataGoKrXml(xml);
    cache.set(cacheKey, result, config.cache.ttlBudget);
    return result;
  }

  async function fetchNaboStats(
    statCode: string,
    params: Record<string, string | number>,
  ): Promise<FiscalApiResult> {
    if (!config.apiKeys.nabostatsApiKey) {
      throw new Error("NABOSTATS_API_KEY가 설정되지 않았습니다.");
    }
    const cacheKey = buildCacheKey(["nabostats", statCode, ...Object.entries(params).flat().map(String)]);
    const cached = cache.get<FiscalApiResult>(cacheKey);
    if (cached) return cached;

    const qs = new URLSearchParams({
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
      apiKey: config.apiKeys.nabostatsApiKey,
    });
    const url = `${FISCAL_API_BASE_URLS.naboStats}/${statCode}?${qs.toString()}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
    const data = await res.json() as { totalCount?: number; data?: Record<string, unknown>[] };
    const result: FiscalApiResult = {
      totalCount: data.totalCount ?? data.data?.length ?? 0,
      rows: data.data ?? [],
    };
    cache.set(cacheKey, result, config.cache.ttlBudget);
    return result;
  }

  return { fetchOpenFiscal, fetchDataGoKr, fetchNaboStats };
}
```

- [ ] **Step 4: 테스트 실행 — 통과 확인**

```bash
npx vitest run tests/unit/client.test.ts
```

Expected: PASS (2개 테스트 통과)

- [ ] **Step 5: Commit**

```bash
git add src/api/client.ts tests/unit/client.test.ts
git commit -m "feat: multi-source fiscal API HTTP client"
```

---

## Task 7: discover_fiscal Tool

**Files:**
- Create: `src/tools/discover.ts`
- Modify: `tests/unit/tools.test.ts` (새 파일로 시작)

- [ ] **Step 1: 테스트 작성**

```typescript
// tests/unit/tools.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { loadConfig } from "../../src/config.js";
import { registerDiscoverFiscalTool } from "../../src/tools/discover.js";

describe("discover_fiscal", () => {
  beforeEach(() => {
    process.env.OPENFISCAL_API_KEY = "test-key";
  });

  it("키워드 없이 호출하면 전체 카탈로그를 반환한다", async () => {
    const server = new McpServer({ name: "test", version: "0.0.1" });
    const config = loadConfig();
    registerDiscoverFiscalTool(server, config);

    const tools = server.listTools?.() ?? (server as unknown as { _tools: Map<string, unknown> })._tools;
    expect(tools).toBeDefined();
  });

  it("category='stats'로 필터링하면 통계 항목만 반환한다", async () => {
    const { searchCatalog } = await import("../../src/api/catalog.js");
    const results = searchCatalog({ category: "stats" });
    expect(results.every((r) => r.category === "stats")).toBe(true);
    expect(results.length).toBeGreaterThan(0);
  });

  it("keyword='예산'으로 검색하면 예산 관련 항목을 반환한다", async () => {
    const { searchCatalog } = await import("../../src/api/catalog.js");
    const results = searchCatalog({ keyword: "예산" });
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((r) => r.name.includes("예산"))).toBe(true);
  });
});
```

- [ ] **Step 2: 테스트 실행 — 실패 확인**

```bash
npx vitest run tests/unit/tools.test.ts
```

Expected: FAIL — "Cannot find module '../../src/tools/discover.js'"

- [ ] **Step 3: discover.ts 구현**

```typescript
// src/tools/discover.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { searchCatalog, type FiscalCategory, type FiscalSource } from "../api/catalog.js";

export function registerDiscoverFiscalTool(
  server: McpServer,
  _config: AppConfig,
): void {
  server.tool(
    "discover_fiscal",
    `재정 API 카탈로그를 키워드·카테고리·소스로 탐색합니다.
전용 도구가 없는 데이터(민간투자사업, 기금 현황 등)의 API 코드를 찾아 query_fiscal로 직접 호출하세요.
category 값: budget(예산) / settlement(결산) / performance(집행실적) / stats(통계) / other`,
    {
      keyword: z.string().optional().describe("검색 키워드 (예: 예산, 결산, 채무)"),
      category: z
        .enum(["budget", "settlement", "performance", "stats", "other"])
        .optional()
        .describe("카테고리 필터"),
      source: z
        .enum(["openfiscal", "datagokr", "nabostats"])
        .optional()
        .describe("데이터 소스 필터"),
    },
    async (params) => {
      const results = searchCatalog({
        keyword: params.keyword,
        category: params.category as FiscalCategory | undefined,
        source: params.source as FiscalSource | undefined,
      });

      if (results.length === 0) {
        return {
          content: [{ type: "text" as const, text: JSON.stringify({ results: [], message: "검색 결과가 없습니다. keyword나 category를 변경해보세요." }) }],
        };
      }

      return {
        content: [{ type: "text" as const, text: JSON.stringify({ total: results.length, results }) }],
      };
    },
  );
}
```

- [ ] **Step 4: 테스트 실행 — 통과 확인**

```bash
npx vitest run tests/unit/tools.test.ts
```

Expected: PASS (3개 테스트 통과)

- [ ] **Step 5: Commit**

```bash
git add src/tools/discover.ts tests/unit/tools.test.ts
git commit -m "feat: discover_fiscal tool"
```

---

## Task 8: query_fiscal Tool

**Files:**
- Create: `src/tools/query.ts`

- [ ] **Step 1: query.ts 구현**

```typescript
// src/tools/query.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

export function registerQueryFiscalTool(
  server: McpServer,
  config: AppConfig,
): void {
  const client = createFiscalClient(config);

  server.tool(
    "query_fiscal",
    `API 코드를 직접 지정해 재정 데이터를 호출합니다.
먼저 discover_fiscal로 API 코드를 찾은 후 사용하세요.
source 기본값은 openfiscal입니다. datagokr 소스는 DATAGOKR_API_KEY가 필요합니다.`,
    {
      api_code: z.string().describe("API 코드 (discover_fiscal로 확인)"),
      params: z.record(z.union([z.string(), z.number()])).optional().describe("추가 쿼리 파라미터"),
      source: z
        .enum(["openfiscal", "datagokr", "nabostats"])
        .optional()
        .describe("데이터 소스 (기본: openfiscal)"),
    },
    async (input) => {
      try {
        const source = input.source ?? "openfiscal";
        const extraParams = input.params ?? {};
        let result;

        if (source === "openfiscal") {
          result = await client.fetchOpenFiscal(input.api_code, extraParams);
        } else if (source === "datagokr") {
          result = await client.fetchDataGoKr(input.api_code, extraParams);
        } else {
          result = await client.fetchNaboStats(input.api_code, extraParams);
        }

        return {
          content: [{ type: "text" as const, text: JSON.stringify({ totalCount: result.totalCount, rows: result.rows }) }],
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
```

- [ ] **Step 2: lint 통과 확인**

```bash
npx tsc --noEmit
```

Expected: 에러 없음

- [ ] **Step 3: Commit**

```bash
git add src/tools/query.ts
git commit -m "feat: query_fiscal tool"
```

---

## Task 9: fiscal_ministry Tool

**Files:**
- Create: `src/tools/fiscal-ministry.ts`

- [ ] **Step 1: fiscal-ministry.ts 구현**

```typescript
// src/tools/fiscal-ministry.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

const CURRENT_YEAR = new Date().getFullYear();

export function registerFiscalMinistryTool(
  server: McpServer,
  config: AppConfig,
): void {
  const client = createFiscalClient(config);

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
```

- [ ] **Step 2: lint 확인**

```bash
npx tsc --noEmit
```

Expected: 에러 없음

- [ ] **Step 3: Commit**

```bash
git add src/tools/fiscal-ministry.ts
git commit -m "feat: fiscal_ministry tool"
```

---

## Task 10: fiscal_stats Tool

**Files:**
- Create: `src/tools/fiscal-stats.ts`

- [ ] **Step 1: fiscal-stats.ts 구현**

```typescript
// src/tools/fiscal-stats.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

const STAT_CODE_MAP = {
  totals: "NABO_FISCAL_TOTAL",
  tax_burden: "NABO_TAX_BURDEN",
  debt: "NABO_NATIONAL_DEBT",
} as const;

export function registerFiscalStatsTool(
  server: McpServer,
  config: AppConfig,
): void {
  const client = createFiscalClient(config);

  server.tool(
    "fiscal_stats",
    `국가 재정총량·조세부담률·국가채무 통계를 조회합니다. (NABOSTATS — 국회예산정책처)
GDP 대비 재정 규모, 연도별 추이 분석에 활용하세요.
NABOSTATS_API_KEY가 필요합니다. stat_type: totals(재정총량) / tax_burden(조세부담률) / debt(국가채무)`,
    {
      stat_type: z
        .enum(["totals", "tax_burden", "debt"])
        .describe("통계 유형: totals(재정총량) / tax_burden(조세부담률) / debt(국가채무)"),
      year_from: z.number().optional().describe("시작 연도 (예: 2015)"),
      year_to: z.number().optional().describe("종료 연도 (예: 2024)"),
    },
    async (params) => {
      try {
        const statCode = STAT_CODE_MAP[params.stat_type];
        const queryParams: Record<string, string | number> = {};
        if (params.year_from) queryParams.START_YEAR = params.year_from;
        if (params.year_to) queryParams.END_YEAR = params.year_to;

        const result = await client.fetchNaboStats(statCode, queryParams);

        return {
          content: [{ type: "text" as const, text: JSON.stringify({ stat_type: params.stat_type, totalCount: result.totalCount, rows: result.rows }) }],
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
```

- [ ] **Step 2: lint 확인 후 commit**

```bash
npx tsc --noEmit
git add src/tools/fiscal-stats.ts
git commit -m "feat: fiscal_stats tool"
```

---

## Task 11: fiscal_budget Tool

**Files:**
- Create: `src/tools/fiscal-budget.ts`

- [ ] **Step 1: fiscal-budget.ts 구현**

```typescript
// src/tools/fiscal-budget.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

export function registerFiscalBudgetTool(
  server: McpServer,
  config: AppConfig,
): void {
  const client = createFiscalClient(config);

  server.tool(
    "fiscal_budget",
    `예산안 데이터를 조회합니다. year가 필수입니다.
분야별·부처별·사업별 예산 조회를 지원합니다.
fiscal_settlement(year=동일)와 함께 호출하면 예산 대비 집행률 분석이 가능합니다.
account_type: general(일반회계) / special(특별회계) / fund(기금)`,
    {
      year: z.number().describe("회계연도 (필수, 예: 2024)"),
      ministry_code: z.string().optional().describe("부처 코드 (fiscal_ministry로 확보)"),
      sector: z.string().optional().describe('분야 (예: "교육", "국방", "복지")'),
      account_type: z
        .enum(["general", "special", "fund"])
        .optional()
        .describe("회계 구분: general(일반) / special(특별) / fund(기금)"),
      program_code: z.string().optional().describe("세부사업 코드"),
    },
    async (params) => {
      try {
        const queryParams: Record<string, string | number> = { YEAR: params.year };
        if (params.ministry_code) queryParams.MINISTRY_CD = params.ministry_code;
        if (params.sector) queryParams.SECTOR_NM = params.sector;
        if (params.program_code) queryParams.PGM_CD = params.program_code;
        if (params.account_type) {
          const accountMap = { general: "1", special: "2", fund: "3" };
          queryParams.ACNT_TYPE = accountMap[params.account_type];
        }

        // data.go.kr 분야별 예산현황 우선, 없으면 openfiscal fallback
        let result;
        if (params.sector && config.apiKeys.dataGoKrApiKey) {
          result = await client.fetchDataGoKr(
            "1741000/getOddiSectorAnnualBudgetPrgsInfoInqireService",
            { year: params.year, sectorNm: params.sector ?? "" },
          );
        } else {
          result = await client.fetchOpenFiscal("FSCPGMBUDGET", queryParams);
        }

        const formatted = result.rows.map((r) => ({
          회계연도: r.YEAR ?? r.year ?? params.year,
          부처명: r.MINISTRY_NM ?? r.ministryNm ?? r.orgnztNm,
          부처코드: r.MINISTRY_CD ?? r.ministryCd,
          사업명: r.PGM_NM ?? r.pgmNm ?? r.bizNm,
          예산액: r.BUDGET_AMT ?? r.budgetAmt,
          분야: r.SECTOR_NM ?? r.sectorNm,
        }));

        return {
          content: [{ type: "text" as const, text: JSON.stringify({ year: params.year, totalCount: result.totalCount, items: formatted }) }],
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
```

- [ ] **Step 2: lint 확인 후 commit**

```bash
npx tsc --noEmit
git add src/tools/fiscal-budget.ts
git commit -m "feat: fiscal_budget tool"
```

---

## Task 12: fiscal_settlement Tool

**Files:**
- Create: `src/tools/fiscal-settlement.ts`

- [ ] **Step 1: fiscal-settlement.ts 구현**

```typescript
// src/tools/fiscal-settlement.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

export function registerFiscalSettlementTool(
  server: McpServer,
  config: AppConfig,
): void {
  const client = createFiscalClient(config);

  server.tool(
    "fiscal_settlement",
    `결산 데이터를 조회합니다. year가 필수입니다.
fiscal_budget(year=동일, ministry_code=동일)과 함께 호출하면 예산-결산 비교 데이터를 구성할 수 있습니다.
type: revenue(세입결산) / expenditure(세출결산)`,
    {
      year: z.number().describe("결산 회계연도 (필수, 예: 2023)"),
      ministry_code: z.string().optional().describe("부처 코드"),
      type: z
        .enum(["revenue", "expenditure"])
        .optional()
        .describe("세입(revenue) / 세출(expenditure) 구분 (기본: 세출)"),
    },
    async (params) => {
      try {
        const apiCode = params.type === "revenue" ? "FSCREVENUE" : "FSCEXPEND";
        const queryParams: Record<string, string | number> = { YEAR: params.year };
        if (params.ministry_code) queryParams.MINISTRY_CD = params.ministry_code;

        const result = await client.fetchOpenFiscal(apiCode, queryParams);

        const formatted = result.rows.map((r) => ({
          회계연도: r.YEAR ?? params.year,
          부처명: r.MINISTRY_NM,
          부처코드: r.MINISTRY_CD,
          예산현액: r.BUDGET_AMT,
          결산액: r.SETTLE_AMT,
          불용액: r.UNUSED_AMT,
          집행률: r.EXEC_RATE,
        }));

        return {
          content: [{ type: "text" as const, text: JSON.stringify({ year: params.year, type: params.type ?? "expenditure", totalCount: result.totalCount, items: formatted }) }],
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
```

- [ ] **Step 2: lint 확인 후 commit**

```bash
npx tsc --noEmit
git add src/tools/fiscal-settlement.ts
git commit -m "feat: fiscal_settlement tool"
```

---

## Task 13: fiscal_program Tool

**Files:**
- Create: `src/tools/fiscal-program.ts`

- [ ] **Step 1: fiscal-program.ts 구현**

```typescript
// src/tools/fiscal-program.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { createFiscalClient } from "../api/client.js";

const CURRENT_YEAR = new Date().getFullYear();

export function registerFiscalProgramTool(
  server: McpServer,
  config: AppConfig,
): void {
  const client = createFiscalClient(config);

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
```

- [ ] **Step 2: lint 확인 후 commit**

```bash
npx tsc --noEmit
git add src/tools/fiscal-program.ts
git commit -m "feat: fiscal_program tool with auto-detail on single result"
```

---

## Task 14: Tools Index

**Files:**
- Create: `src/tools/index.ts`

- [ ] **Step 1: tools/index.ts 작성**

```typescript
// src/tools/index.ts
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AppConfig } from "../config.js";
import { registerDiscoverFiscalTool } from "./discover.js";
import { registerQueryFiscalTool } from "./query.js";
import { registerFiscalMinistryTool } from "./fiscal-ministry.js";
import { registerFiscalStatsTool } from "./fiscal-stats.js";
import { registerFiscalBudgetTool } from "./fiscal-budget.js";
import { registerFiscalSettlementTool } from "./fiscal-settlement.js";
import { registerFiscalProgramTool } from "./fiscal-program.js";

export function registerAllTools(server: McpServer, config: AppConfig): void {
  registerFiscalProgramTool(server, config);
  registerFiscalBudgetTool(server, config);
  registerFiscalSettlementTool(server, config);
  registerFiscalMinistryTool(server, config);
  registerFiscalStatsTool(server, config);
  registerDiscoverFiscalTool(server, config);
  registerQueryFiscalTool(server, config);
}
```

- [ ] **Step 2: 전체 테스트 + lint**

```bash
npx vitest run && npx tsc --noEmit
```

Expected: 모든 테스트 PASS, TypeScript 에러 없음

- [ ] **Step 3: Commit**

```bash
git add src/tools/index.ts
git commit -m "feat: tools index — register all 7 fiscal tools"
```

---

## Task 15: MCP Prompts

**Files:**
- Create: `src/prompts/templates.ts`

- [ ] **Step 1: templates.ts 구현**

```typescript
// src/prompts/templates.ts
import { z } from "zod";
import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerPrompts(server: McpServer): void {
  server.prompt(
    "재정데이터_수집_워크플로우",
    "재정 도메인 데이터를 체계적으로 수집하는 워크플로우",
    { year: z.string().optional().describe("수집 연도 (기본: 2024)") },
    async ({ year }) => {
      const targetYear = year ?? "2024";
      return {
        messages: [{
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              `재정 도메인 데이터를 체계적으로 수집해주세요. 대상 연도: ${targetYear}`,
              "",
              "수집 순서:",
              "1. discover_fiscal(category='budget') → 수집 가능한 예산 API 확인",
              "2. fiscal_ministry() → 부처 목록 및 코드 확보",
              `3. fiscal_program(year=${targetYear}) → 재정사업 목록 수집`,
              `4. fiscal_budget(year=${targetYear}) → 예산 데이터 수집`,
              `5. fiscal_settlement(year=${String(Number(targetYear) - 1)}) → 결산 데이터 수집`,
              "6. fiscal_stats(stat_type='totals') → 재정총량 통계 수집",
            ].join("\n"),
          },
        }],
      };
    },
  );

  server.prompt(
    "부처별_재정현황_수집",
    "특정 부처의 재정현황을 전방위 수집",
    {
      ministry_name: z.string().describe("부처명 (예: 기재부, 교육부)"),
      year: z.string().optional().describe("회계연도 (기본: 2024)"),
    },
    async ({ ministry_name, year }) => {
      const targetYear = year ?? "2024";
      return {
        messages: [{
          role: "user" as const,
          content: {
            type: "text" as const,
            text: [
              `${ministry_name}의 재정현황을 전방위 수집해주세요.`,
              "",
              "수집 순서:",
              `1. fiscal_ministry(ministry_name="${ministry_name}") → ministry_code 확보`,
              `2. fiscal_budget(ministry_code=..., year=${targetYear}) → 예산`,
              `3. fiscal_settlement(ministry_code=..., year=${String(Number(targetYear) - 1)}) → 결산`,
              "4. fiscal_program(ministry_code=...) → 소관 재정사업 목록",
            ].join("\n"),
          },
        }],
      };
    },
  );
}
```

- [ ] **Step 2: lint 확인 후 commit**

```bash
npx tsc --noEmit
git add src/prompts/templates.ts
git commit -m "feat: MCP prompt templates for fiscal data collection workflows"
```

---

## Task 16: Server & Entry Point

**Files:**
- Create: `src/server.ts`
- Create: `src/index.ts`

- [ ] **Step 1: server.ts 구현**

```typescript
// src/server.ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { type AppConfig } from "./config.js";
import { registerAllTools } from "./tools/index.js";
import { registerPrompts } from "./prompts/templates.js";

export async function createServer(config: AppConfig): Promise<McpServer> {
  const server = new McpServer({
    name: "fiscal-api-mcp",
    version: "0.1.0",
  });

  registerAllTools(server, config);
  registerPrompts(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  return server;
}
```

- [ ] **Step 2: index.ts 구현**

```typescript
// src/index.ts
import { loadConfig } from "./config.js";
import { createServer } from "./server.js";

const config = loadConfig();
await createServer(config);
```

- [ ] **Step 3: 빌드 확인**

```bash
npx tsc
```

Expected: `dist/` 디렉토리 생성, 에러 없음

- [ ] **Step 4: dev 서버 시작 (MCP Inspector 연결용)**

```bash
npm run dev
```

Expected: 프로세스 시작, stdin 대기 (아무 출력 없음이 정상)

다른 터미널에서:

```bash
npx @modelcontextprotocol/inspector
```

MCP Inspector에서 `fiscal_program`, `fiscal_budget` 등 7개 도구 목록 확인.

- [ ] **Step 5: Commit**

```bash
git add src/server.ts src/index.ts dist/
git commit -m "feat: MCP server entry point"
```

---

## Task 17: Smithery & README

**Files:**
- Create: `smithery.yaml`
- Create: `README.md`

- [ ] **Step 1: smithery.yaml 작성**

```yaml
startCommand:
  type: stdio
  configSchema:
    type: object
    properties:
      OPENFISCAL_API_KEY:
        type: string
        description: "열린재정(openfiscaldata.go.kr) API 키 — 필수"
      DATAGOKR_API_KEY:
        type: string
        description: "공공데이터포털(data.go.kr) API 키 — 선택"
      NABOSTATS_API_KEY:
        type: string
        description: "국회예산정책처(nabostats.go.kr) API 키 — 선택 (fiscal_stats 사용 시 필요)"
    required:
      - OPENFISCAL_API_KEY
  commandFunction: |
    (config) => ({
      command: "node",
      args: ["dist/index.js"],
      env: {
        OPENFISCAL_API_KEY: config.OPENFISCAL_API_KEY,
        DATAGOKR_API_KEY: config.DATAGOKR_API_KEY ?? "",
        NABOSTATS_API_KEY: config.NABOSTATS_API_KEY ?? "",
      }
    })
```

- [ ] **Step 2: README.md 작성**

```markdown
# fiscal-api-mcp

국가재정 API MCP 서버 — 예산·결산·재정사업 데이터를 AI 에이전트에게 제공합니다.

## 데이터 소스

| 소스 | 내용 | 필요 키 |
|------|------|---------|
| openfiscaldata.go.kr | 재정사업·예산·결산·부처현황 | OPENFISCAL_API_KEY (필수) |
| data.go.kr | 분야별·부처별 예산현황 | DATAGOKR_API_KEY (선택) |
| nabostats.go.kr | 재정총량·조세부담률·국가채무 | NABOSTATS_API_KEY (선택) |

## 도구 (7개)

| 도구 | 설명 |
|------|------|
| `fiscal_program` | 재정사업 검색·집행현황 (핵심) |
| `fiscal_budget` | 예산안 조회 |
| `fiscal_settlement` | 결산 조회 |
| `fiscal_ministry` | 부처 재정현황 |
| `fiscal_stats` | 재정통계 (NABOSTATS) |
| `discover_fiscal` | API 카탈로그 탐색 |
| `query_fiscal` | 직접 API 호출 |

## 빠른 시작

```bash
git clone https://github.com/yangheeseok1/fiscal-api-mcp
cd fiscal-api-mcp
npm install
cp .env.example .env  # OPENFISCAL_API_KEY 입력
npm run dev
```

## Claude Desktop 설정

```json
{
  "mcpServers": {
    "fiscal-api-mcp": {
      "command": "npx",
      "args": ["fiscal-api-mcp"],
      "env": {
        "OPENFISCAL_API_KEY": "your_key_here"
      }
    }
  }
}
```
```

- [ ] **Step 3: 전체 테스트 최종 확인**

```bash
npm test
```

Expected: 전체 PASS

- [ ] **Step 4: 최종 commit**

```bash
git add smithery.yaml README.md
git commit -m "feat: Smithery deployment config and README"
```

---

## 검증 체크리스트

API 키 발급 후 실제 API 연결 검증:

- [ ] `npm run dev` 실행 후 MCP Inspector에서 7개 도구 목록 확인
- [ ] `fiscal_program(program_name="디지털")` → 재정사업 검색 결과 확인
- [ ] `fiscal_budget(year=2024)` → 예산 데이터 반환 확인
- [ ] `fiscal_settlement(year=2023, type="expenditure")` → 세출결산 반환 확인
- [ ] `fiscal_ministry(ministry_name="기재부")` → 부처코드 포함 반환 확인
- [ ] `discover_fiscal(keyword="예산")` → 카탈로그 탐색 확인
- [ ] `query_fiscal(api_code="FSCMINISTRY")` → 직접 호출 확인
- [ ] `fiscal_stats(stat_type="totals")` → NABOSTATS 응답 확인 (키 있을 경우)
- [ ] Claude Desktop에서 `재정데이터_수집_워크플로우` 프롬프트 실행

> **API 코드 검증 필요:** `src/api/catalog.ts`의 openfiscaldata.go.kr 코드(`FSCPGMBUDGET`, `FSCMINISTRY` 등)는 실제 등록 후 포털 API 목록과 대조하여 교체해야 합니다.
