// scripts/crawl-openfiscal-apis.js
// 열린재정 OpenAPI 명세 전체 수집 (백엔드 API 직접 호출 방식)

import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = join(__dirname, '../_workspace');
const BASE = 'https://www.openfiscaldata.go.kr';

const HEADERS = {
  'Content-Type': 'application/json;charset=UTF-8',
  'Accept': 'application/json, text/javascript, */*',
  'Referer': `${BASE}/op/ko/ds/UOPKODSA06`,
};

// ── 1. 전체 API 목록 조회 ─────────────────────────────────────
async function fetchAllApis() {
  console.log('📋 전체 API 목록 조회 중...');
  const results = [];
  let pageIndex = 1;
  const pageSize = 100;

  while (true) {
    const res = await fetch(`${BASE}/op/ko/ds/selectOpenApiList.do`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ pageIndex, pageSize, searchText: '', searchDiv: '' }),
    });

    if (!res.ok) throw new Error(`목록 조회 실패: HTTP ${res.status}`);
    const data = await res.json();

    const items = Array.isArray(data) ? data : data.list ?? data.data ?? [];
    if (items.length === 0) break;

    results.push(...items);
    console.log(`  페이지 ${pageIndex}: ${items.length}개 수집 (누적 ${results.length}개)`);

    if (items.length < pageSize) break;
    pageIndex++;
  }

  console.log(`✅ 총 ${results.length}개 API 목록 수집 완료\n`);
  return results;
}

// ── 2. API 상세 정보 조회 ─────────────────────────────────────
async function fetchApiDetail(odtId, odtNm) {
  // 상세 엔드포인트 후보들 시도
  const endpoints = [
    `${BASE}/op/ko/ds/selectOpenApiDetail.do`,
    `${BASE}/op/ko/ds/selectOpenApiDtl.do`,
    `${BASE}/op/ko/ds/UOPKODSA07`,
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: HEADERS,
        body: JSON.stringify({ odtId }),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data && Object.keys(data).length > 2) {
        return data;
      }
    } catch {}
  }

  // GET 방식도 시도
  try {
    const res = await fetch(`${BASE}/op/ko/ds/selectOpenApiDetail.do?odtId=${odtId}`, {
      headers: { ...HEADERS, 'Content-Type': 'text/html' },
    });
    if (res.ok) {
      const data = await res.json();
      if (data) return data;
    }
  } catch {}

  return null;
}

// ── 3. API 코드 추출 (실제 호출 엔드포인트) ──────────────────
function extractApiCode(detail, odtNm) {
  if (!detail) return null;

  // 응답에서 API 코드나 URL 찾기
  const str = JSON.stringify(detail);
  const codeMatch = str.match(/OPFI\d+|[A-Z][a-zA-Z]+Budget[a-zA-Z]*/);
  if (codeMatch) return codeMatch[0];

  // reqUrl 필드
  const reqUrl = detail.reqUrl ?? detail.apiUrl ?? detail.endpointUrl ?? '';
  if (reqUrl) {
    const parts = reqUrl.split('/');
    return parts[parts.length - 1]?.split('?')[0] ?? null;
  }

  return null;
}

// ── 메인 ──────────────────────────────────────────────────────
async function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  // 1. 목록 수집
  const apiList = await fetchAllApis();
  writeFileSync(join(OUTPUT_DIR, 'api-list-raw.json'), JSON.stringify(apiList, null, 2));

  // 2. 상세 수집
  console.log('🔍 각 API 상세 정보 수집 중...');
  const catalog = [];

  for (const api of apiList) {
    const odtId = api.odtId;
    const odtNm = api.odtNm ?? '';
    const odtEpl = api.odtEpl ?? '';

    process.stdout.write(`  [${catalog.length + 1}/${apiList.length}] ${odtNm}...`);

    const detail = await fetchApiDetail(odtId, odtNm);

    const entry = {
      odtId,
      name: odtNm,
      description: odtEpl,
      detail: detail ?? '상세 조회 실패',
    };

    // 파라미터 추출 시도
    if (detail) {
      entry.params = detail.paramList ?? detail.inParamList ?? detail.reqParamList ?? [];
      entry.responseFields = detail.outputList ?? detail.outParamList ?? detail.rspParamList ?? [];
      entry.endpoint = detail.reqUrl ?? detail.apiUrl ?? '';
      console.log(` ✓ (파라미터 ${entry.params?.length ?? 0}개)`);
    } else {
      console.log(` ✗ 상세 없음`);
    }

    catalog.push(entry);
    await new Promise(r => setTimeout(r, 200)); // 서버 부하 방지
  }

  // 3. 저장
  writeFileSync(
    join(OUTPUT_DIR, 'openfiscal-api-catalog.json'),
    JSON.stringify(catalog, null, 2)
  );

  console.log(`\n✅ 완료! ${catalog.length}개 저장: _workspace/openfiscal-api-catalog.json`);

  // 4. 요약 출력
  const withDetail = catalog.filter(e => e.params?.length > 0);
  console.log(`   상세 파라미터 확보: ${withDetail.length}개 / 전체 ${catalog.length}개`);
}

main().catch(console.error);
