// scripts/fetch-api-specs-direct.js
// 열린재정 내부 API 직접 호출로 스펙 수집 (Playwright 없이)
//
// 실행: node scripts/fetch-api-specs-direct.js
// 결과: _workspace/all-api-specs.json (기존 1~8페이지 데이터에 추가)

import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = join(__dirname, '../_workspace');
const OUT_FILE = join(OUTPUT_DIR, 'all-api-specs.json');
const BASE = 'https://www.openfiscaldata.go.kr';

// 공통 헤더
const HEADERS = {
  'Content-Type': 'application/json',
  'Accept': 'application/json, text/javascript, */*; q=0.01',
  'X-Requested-With': 'XMLHttpRequest',
  'Referer': `${BASE}/op/ko/ds/UOPKODSA06`,
  'Origin': BASE,
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};

// POST 요청 헬퍼
async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return res.json();
}

// form-encoded POST 헬퍼 (목록 API용)
async function postForm(url, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      ...HEADERS,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    },
    body: new URLSearchParams(params).toString(),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return res.json();
}

// ── 1. 목록 API: 한 페이지의 API 목록 가져오기 ──────────────────
async function fetchApiList(pageIndex) {
  const data = await postForm(`${BASE}/op/ko/ds/selectOpenApiList.do`, {
    searchDiv: 'odtNm',
    searchText: '',
    ofdSysDivCd: 'K',
    pageIndex: String(pageIndex),
    page: String(pageIndex),
    rowPerPage: '10',
  });
  // 응답: 배열 [{odtId, odtNm, totCnt, ...}, ...]
  return Array.isArray(data) ? data : [];
}

// ── 2. 상세 서비스 정보: rlsSvTyCd, odtSvSeq 파악 ─────────────
async function fetchSrvInfo(odtId) {
  const data = await postJson(`${BASE}/op/ko/sd/dtsStats/selectSrvDtlInfoList.do`, {
    opKoSdDtsStatsDVO: { odtId },
  });
  // selectSrvInfoList: [{rlsSvTyCd: "S"|"A", odtSvSeq: "1"|"2", ...}]
  return data.selectSrvInfoList ?? [];
}

// ── 3. API 스펙: 파라미터 + URL ──────────────────────────────────
async function fetchAcolSpec(odtId, odtSvSeq, odtNm) {
  const data = await postJson(`${BASE}/op/ko/sd/dtsStatsAcol/selectAcolViewList.do`, {
    odtId,
    rlsSvTyCd: 'A',
    odtSvSeq: String(odtSvSeq),
    odtNm,
    paramVO: { odtNm },
  });
  return data;
}

// ── 4. 미리보기(통계형) 스펙: 응답필드 ──────────────────────────
async function fetchPreviewSpec(odtId, odtSvSeq, dsId) {
  if (!dsId) return null;
  try {
    const data = await postJson(`${BASE}/op/ko/sm/preview/rowSheet/getPreviewInfo.do`, {
      odtId,
      rlsSvTyCd: 'S',
      odtSvSeq: String(odtSvSeq),
      dsId,
    });
    return data;
  } catch {
    return null;
  }
}

// ── 슬립 ────────────────────────────────────────────────────────
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ── 메인 ────────────────────────────────────────────────────────
async function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  // 기존 데이터 로드 (1~8페이지)
  const allSpecs = existsSync(OUT_FILE)
    ? JSON.parse(readFileSync(OUT_FILE, 'utf8'))
    : [];
  const doneNames = new Set(allSpecs.map(s => s.name.split('\n')[0].trim()));
  console.log(`📂 기존 데이터: ${allSpecs.length}개 로드 (이름 ${doneNames.size}개 완료)\n`);

  // 전체 페이지 목록 수집 (1페이지부터 끝까지)
  console.log('── 전체 API 목록 수집 중...');
  const allItems = [];
  for (let page = 1; page <= 30; page++) {
    const items = await fetchApiList(page);
    if (items.length === 0) {
      console.log(`  페이지 ${page}: 0개 → 종료`);
      break;
    }
    console.log(`  페이지 ${page}: ${items.length}개`);
    allItems.push(...items);
    await sleep(200);
  }
  console.log(`  총 ${allItems.length}개 항목 발견\n`);

  // 총 개수 확인 (첫 항목의 totCnt)
  const totCnt = allItems[0]?.totCnt ?? allItems.length;
  console.log(`  (totCnt: ${totCnt})\n`);

  // 새 항목만 필터
  const newItems = allItems.filter(item => {
    const name = (item.odtNm ?? '').trim();
    return name && !doneNames.has(name);
  });
  console.log(`── 새로 수집할 항목: ${newItems.length}개\n`);

  let processed = 0;
  for (const item of newItems) {
    const odtId = item.odtId;
    const odtNm = (item.odtNm ?? '').trim();

    console.log(`[${processed + 1}/${newItems.length}] "${odtNm}" (odtId: ${odtId})`);

    try {
      // 서비스 정보 조회
      const srvInfos = await fetchSrvInfo(odtId);
      await sleep(150);

      // API 타입(rlsSvTyCd=A)과 통계 타입(S) 분리
      const apiSrv = srvInfos.find(s => s.rlsSvTyCd === 'A');
      const statsSrv = srvInfos.find(s => s.rlsSvTyCd === 'S');

      const spec = {
        name: odtNm,
        odtId,
        endpoint: '',
        apiCode: '',
        basicParams: [],
        searchParams: [],
        responseFields: [],
      };

      // API 스펙 조회 (파라미터 + URL)
      if (apiSrv) {
        const acolData = await fetchAcolSpec(odtId, apiSrv.odtSvSeq, odtNm);
        await sleep(150);

        // 파라미터 추출
        const reqVars = acolData.selectApiReqVarList ?? [];
        spec.searchParams = reqVars.map(v => ({
          name: v.dsColId ?? '',
          type: v.reqType ?? '',
          desc: v.dpColHgNm ?? v.colEpl ?? '',
          required: (v.reqType ?? '').includes('필수'),
        })).filter(p => p.name);

        // URL 추출 (uriFull 또는 dmndUrl)
        const urlInfo = acolData.selectApiRes ?? acolData;
        const fullUrl = urlInfo.uriFull ?? urlInfo.dmndUrl ?? '';
        if (fullUrl) {
          spec.endpoint = fullUrl.split('?')[0];
          spec.apiCode = spec.endpoint.split('/').pop();
        }

        // URL이 없으면 reqVars에서 찾기
        if (!spec.endpoint && reqVars.length > 0) {
          const u = reqVars[0]?.uriFull ?? reqVars[0]?.dmndUrl ?? '';
          if (u) {
            spec.endpoint = u.split('?')[0];
            spec.apiCode = spec.endpoint.split('/').pop();
          }
        }
      }

      // 응답필드 조회 (통계형)
      if (statsSrv) {
        const previewData = await fetchPreviewSpec(odtId, statsSrv.odtSvSeq, item.dsId ?? statsSrv.dsId);
        if (previewData?.rowSheetList) {
          spec.responseFields = (previewData.rowSheetList ?? []).map(f => ({
            id: f.colId ?? f.dsColId ?? '',
            name: f.colHgNm ?? f.dpColHgNm ?? '',
            desc: f.colEpl ?? '',
          })).filter(f => f.id);
        }
      }

      console.log(`   ✓ endpoint: ${spec.endpoint || '없음'}, params: ${spec.searchParams.length}개`);

      allSpecs.push(spec);
      doneNames.add(odtNm);
      processed++;

      // 중간 저장
      writeFileSync(OUT_FILE, JSON.stringify(allSpecs, null, 2));

    } catch (err) {
      console.log(`   ⚠️ 오류: ${err.message}`);
    }

    await sleep(300);
  }

  // 최종 저장
  writeFileSync(OUT_FILE, JSON.stringify(allSpecs, null, 2));
  console.log(`\n✅ 완료! 총 ${allSpecs.length}개 저장 → all-api-specs.json`);
  console.log(`   endpoint 확보: ${allSpecs.filter(s => s.endpoint).length}/${allSpecs.length}`);
  console.log(`   searchParams 확보: ${allSpecs.filter(s => s.searchParams.length > 0).length}/${allSpecs.length}`);
}

main().catch(console.error);
