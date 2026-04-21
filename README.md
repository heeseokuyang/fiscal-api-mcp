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
