# fiscal-api-mcp 설계 문서

**날짜:** 2026-04-21  
**목적:** 국가재정 API를 MCP 서버로 래핑하여 재정 도메인 온톨로지 구축용 데이터 수집 레이어 제공  
**레퍼런스:** [assembly-api-mcp](https://github.com/hollobit/assembly-api-mcp)

---

## 1. 프로젝트 개요

### 목표
- openfiscaldata.go.kr(열린재정) + data.go.kr(공공데이터포털) 재정 API를 MCP 도구로 래핑
- AI 에이전트가 재정 데이터를 수집하여 온톨로지에 삽입하는 워크플로우 지원
- 도구 설명 + 시스템 프롬프트에 리워드 엔지니어링 적용
- Smithery 배포 + GitHub 공개 (`yangheeseok1/fiscal-api-mcp`)

### 제외 범위
- 온톨로지 변환/저장 로직 (외부 파이프라인에서 처리)
- 지방재정 API (행정안전부 지방재정365 등)
- 기업 재무정보 (금융위원회 데이터)

---

## 2. 데이터 소스

### openfiscaldata.go.kr (열린재정) — 주 소스
- **운영:** 기획재정부
- **인증:** SNS 인증 후 API 키 발급 (최대 10개)
- **포맷:** REST + JSON
- **커버리지:** 예산·결산·재정사업·재정통계 등 약 150개 데이터셋

### data.go.kr (공공데이터포털) — 보조 소스
- **운영:** 행정안전부
- **인증:** 회원가입 후 API 키 발급
- **포맷:** REST + XML/JSON
- **재정 API:** 기획재정부 제공 분야별/부처별 예산현황, 세출 세부사업

### NABOSTATS (국회예산정책처) — 통계 소스
- **운영:** 국회예산정책처
- **인증:** API 키
- **포맷:** REST + JSON
- **커버리지:** 재정총량, 조세부담률, 국가채무 통계

---

## 3. MCP 도구 설계 (7개)

### 도구 명세

#### `fiscal_program` — 재정사업 조회 (핵심)
```
재정사업을 검색하고 예산·집행 현황을 조회합니다.
사업명·부처·연도로 검색, 단일 결과면 예산+성과 통합 상세 자동반환.
program_code 확보 후 fiscal_budget·fiscal_settlement 체이닝으로 시계열 분석 가능.
```
| 파라미터 | 타입 | 설명 |
|---------|------|------|
| `program_name` | string? | 재정사업명 (부분 일치) |
| `program_code` | string? | 사업코드 (직접 지정 시 상세 즉시 반환) |
| `ministry_code` | string? | 부처 코드 |
| `year` | number? | 회계연도 (기본: 현재 연도) |

**소스:** openfiscaldata.go.kr (재정사업별 예산 시계열, 재정사업 집행실적)

---

#### `fiscal_budget` — 예산 조회
```
예산안 데이터를 조회합니다. year 필수.
분야별·부처별·사업별 예산 조회 지원.
fiscal_settlement(year=동일)와 함께 호출하면 예산 대비 집행률 분석 가능.
```
| 파라미터 | 타입 | 설명 |
|---------|------|------|
| `year` | number | 회계연도 (필수) |
| `ministry_code` | string? | 부처 코드 |
| `sector` | string? | 분야 (교육, 국방, 복지 등) |
| `account_type` | enum? | 회계 구분: general/special/fund |
| `program_code` | string? | 세부사업 코드 |

**소스:** data.go.kr 분야별·부처별 예산현황, openfiscaldata.go.kr 재정수입구조

---

#### `fiscal_settlement` — 결산 조회
```
결산 데이터를 조회합니다. fiscal_budget과 같은 year·ministry_code로 호출하면 예산-결산 비교 데이터 구성 가능.
type으로 세입/세출 구분 가능.
```
| 파라미터 | 타입 | 설명 |
|---------|------|------|
| `year` | number | 결산 회계연도 (필수) |
| `ministry_code` | string? | 부처 코드 |
| `type` | enum? | revenue(세입) / expenditure(세출) |

**소스:** openfiscaldata.go.kr 세입·세출 결산

---

#### `fiscal_ministry` — 부처 재정현황
```
부처 단위 재정현황을 조회합니다. 부처명 부분 일치 검색 지원.
ministry_code를 확보하여 fiscal_budget·fiscal_settlement 체이닝에 활용하세요.
```
| 파라미터 | 타입 | 설명 |
|---------|------|------|
| `ministry_name` | string? | 부처명 (부분 일치, 예: "기재부", "교육부") |
| `ministry_code` | string? | 기관 코드 (직접 지정) |
| `year` | number? | 회계연도 (기본: 현재 연도) |

**소스:** openfiscaldata.go.kr 부처별 재정현황

---

#### `fiscal_stats` — 재정통계
```
국가 재정총량·조세부담률·국가채무 통계를 조회합니다.
GDP 대비 재정 규모, 연도별 추이 분석에 활용하세요.
```
| 파라미터 | 타입 | 설명 |
|---------|------|------|
| `stat_type` | enum | totals(재정총량) / tax_burden(조세부담률) / debt(국가채무) |
| `year_from` | number? | 시작 연도 |
| `year_to` | number? | 종료 연도 |

**소스:** NABOSTATS (국회예산정책처), openfiscaldata.go.kr

---

#### `discover_fiscal` — API 카탈로그 탐색
```
재정 API 카탈로그를 키워드·카테고리로 탐색합니다.
전용 도구가 없는 데이터(민간투자사업, 기금 현황 등)의 API 코드를 찾아 query_fiscal로 직접 호출하세요.
```
| 파라미터 | 타입 | 설명 |
|---------|------|------|
| `keyword` | string? | 검색 키워드 |
| `category` | enum? | budget / settlement / performance / stats / other |
| `source` | enum? | openfiscal / datagokr / nabostats |

**소스:** 내장 API 코드 카탈로그

---

#### `query_fiscal` — 직접 API 호출
```
API 코드를 직접 지정해 openfiscaldata.go.kr를 호출합니다.
먼저 discover_fiscal로 API 코드를 찾은 후 사용하세요.
```
| 파라미터 | 타입 | 설명 |
|---------|------|------|
| `api_code` | string | API 코드 (필수) |
| `params` | object? | 추가 쿼리 파라미터 |
| `source` | enum? | openfiscal(기본) / datagokr |

---

## 4. 리워드 엔지니어링

### 4.1 도구 설명 패턴
- **언제 쓰는지** 명시 (예: "분야별 예산 조회 시")
- **체이닝 힌트** 포함 (예: "program_code로 fiscal_budget 체이닝 가능")
- **자동 동작** 안내 (예: "단일 결과면 상세 자동반환")
- **파라미터 의존성** 설명 (예: "year 필수")

### 4.2 시스템 프롬프트 템플릿 (MCP prompts 리소스)

**`재정데이터_수집_워크플로우`**
```
재정 도메인 데이터를 체계적으로 수집하는 워크플로우:
1. discover_fiscal(category="budget") → 수집 가능한 예산 API 확인
2. fiscal_ministry() → 부처 목록 및 코드 확보
3. fiscal_program(ministry_code=..., year=2024) → 재정사업 목록 수집
4. fiscal_budget(year=2024, ministry_code=...) → 예산 데이터 수집
5. fiscal_settlement(year=2023, ministry_code=...) → 결산 데이터 수집
6. fiscal_stats(stat_type="totals") → 재정총량 통계 수집
```

**`부처별_재정현황_수집`**
```
특정 부처의 재정현황을 전방위 수집:
1. fiscal_ministry(ministry_name="기재부") → ministry_code 확보
2. fiscal_budget(ministry_code=..., year=2024) → 예산
3. fiscal_settlement(ministry_code=..., year=2023) → 결산
4. fiscal_program(ministry_code=...) → 소관 재정사업 목록
```

---

## 5. 아키텍처

### 기술 스택
- **언어:** TypeScript (ESM, NodeNext)
- **MCP SDK:** `@modelcontextprotocol/sdk` ^1.12.0
- **스키마 검증:** `zod`
- **캐시:** SWR TTL LRU (assembly-api-mcp에서 이식)
- **테스트:** vitest
- **XML 파싱:** `fast-xml-parser` (data.go.kr XML 응답)

### 멀티 소스 클라이언트
```
fetchOpenFiscal(apiCode, params)   → openfiscaldata.go.kr
fetchDataGoKr(serviceKey, params)  → data.go.kr (XML→JSON 변환)
fetchNaboStats(statCode, params)   → nabostats.go.kr
```

### 환경 변수
```
OPENFISCAL_API_KEY=   # openfiscaldata.go.kr (필수)
DATAGOKR_API_KEY=     # data.go.kr (선택)
NABOSTATS_API_KEY=    # nabostats.go.kr (선택)
MCP_TRANSPORT=stdio   # stdio | http
```

### 캐시 TTL 전략
| 데이터 유형 | TTL |
|------------|-----|
| 예산 (확정치) | 24시간 |
| 결산 (확정치) | 24시간 |
| 재정사업 목록 | 6시간 |
| 집행실적 (변동) | 1시간 |

---

## 6. 배포

### Smithery 설정
```yaml
startCommand:
  type: stdio
  configSchema:
    properties:
      OPENFISCAL_API_KEY:
        type: string
        description: "열린재정(openfiscaldata.go.kr) API 키"
      DATAGOKR_API_KEY:
        type: string
        description: "공공데이터포털(data.go.kr) API 키 (선택)"
    required: [OPENFISCAL_API_KEY]
```

### GitHub
- 저장소: `yangheeseok1/fiscal-api-mcp`
- npm 패키지: `fiscal-api-mcp`

---

## 7. 검증 방법

1. `npm run dev` → MCP Inspector에서 도구 목록 확인
2. `fiscal_program(program_name="디지털")` → 재정사업 검색 결과 확인
3. `fiscal_budget(year=2024)` → 예산 데이터 반환 확인
4. `fiscal_settlement(year=2023)` → 결산 데이터 반환 확인
5. `discover_fiscal(keyword="예산")` → API 카탈로그 탐색 확인
6. `npm test` → 전체 테스트 통과
7. Claude Desktop에서 재정데이터 수집 워크플로우 실행
