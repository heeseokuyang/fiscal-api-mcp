// scripts/batch-extract-all-apis.js
// 열린재정 OpenAPI 목록을 순서대로 클릭하며 스펙 추출
//
// 실행: node scripts/batch-extract-all-apis.js
// 결과: _workspace/all-api-specs.json

import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = join(__dirname, '../_workspace');
const LIST_URL = 'https://www.openfiscaldata.go.kr/op/ko/ds/UOPKODSA06';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT_FILE = join(OUTPUT_DIR, 'all-api-specs.json');

// ── 로딩 대기 ─────────────────────────────────────────────────
async function waitLoading(page, ms = 2000) {
  await page.waitForFunction(() => {
    const imgs = [...document.querySelectorAll('img')];
    const loading = imgs.find(img => img.src?.includes('waitimage') || img.src?.includes('loading'));
    return !loading || window.getComputedStyle(loading).display === 'none';
  }, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

// ── 현재 페이지의 행 개수 파악 ────────────────────────────────
async function getRowCount(page) {
  return page.evaluate(() => {
    return document.querySelectorAll('table tbody tr').length;
  });
}

// ── n번째 행의 재정데이터명 읽기 ─────────────────────────────
async function getRowName(page, rowIndex) {
  return page.evaluate((idx) => {
    const rows = document.querySelectorAll('table tbody tr');
    const row = rows[idx];
    if (!row) return null;
    const tds = [...row.querySelectorAll('td')];
    // 첫 번째 td는 번호, 두 번째 td가 재정데이터명인 경우가 많음
    // 숫자가 아닌 첫 td 값을 이름으로 사용
    for (const td of tds) {
      const text = td.innerText?.trim();
      if (text && !/^\d+$/.test(text) && text.length > 1) {
        return text;
      }
    }
    return null;
  }, rowIndex);
}

// ── n번째 행 클릭 ────────────────────────────────────────────
async function clickRow(page, rowIndex) {
  return page.evaluate((idx) => {
    const rows = document.querySelectorAll('table tbody tr');
    const row = rows[idx];
    if (!row) return false;
    // 클릭 가능한 td 또는 a 태그 찾기
    const clickable = row.querySelector('a') ?? row.querySelector('td');
    if (clickable) {
      clickable.click();
      return true;
    }
    return false;
  }, rowIndex);
}

// ── 상세 페이지에서 스펙 추출 ────────────────────────────────
async function extractSpec(page, apiName) {
  await waitLoading(page, 2000);

  const tables = await page.evaluate(() => {
    const result = [];
    document.querySelectorAll('table').forEach(table => {
      const headers = [...table.querySelectorAll('th')].map(th => th.innerText.trim()).filter(Boolean);
      const rows = [];
      table.querySelectorAll('tbody tr').forEach(tr => {
        const cells = [...tr.querySelectorAll('td')].map(td => td.innerText.trim());
        if (cells.some(c => c)) rows.push(cells);
      });
      if (rows.length > 0) result.push({ headers, rows });
    });
    return result;
  });

  const spec = {
    name: apiName,
    endpoint: '',
    apiCode: '',
    basicParams: [],
    searchParams: [],
    responseFields: [],
  };

  for (const table of tables) {
    const headerStr = table.headers.join(' ');

    // 기본 인자 (Key, Type, pIndex, pSize)
    if (headerStr.includes('변수명') && headerStr.includes('요청인자타입')) {
      spec.basicParams = table.rows.map(r => ({
        name: r[0] ?? '',
        type: r[1] ?? '',
        desc: r[2] ?? '',
        note: r[3] ?? '',
      }));
    }

    // 검색 요청 인자 (실제 필터 파라미터)
    if (headerStr.includes('항목명') && headerStr.includes('요청인자타입')) {
      spec.searchParams = table.rows.map(r => ({
        name: r[0] ?? '',
        type: r[1] ?? '',
        desc: r[2] ?? '',
        required: (r[1] ?? '').includes('필수'),
      }));
    }

    // 응답 필드
    if (headerStr.includes('항목 ID') || (headerStr.includes('항목명') && headerStr.includes('No'))) {
      spec.responseFields = table.rows.map(r => ({
        id: r[1] ?? '',
        name: r[2] ?? '',
        desc: r[3] ?? '',
      }));
    }

    // API URL
    if (headerStr.includes('주소') || headerStr.includes('URL')) {
      for (const row of table.rows) {
        const urlCell = row.find(c => c.startsWith('http'));
        if (urlCell) {
          spec.endpoint = urlCell.split('?')[0];
          const parts = spec.endpoint.split('/');
          spec.apiCode = parts[parts.length - 1];
        }
      }
    }
  }

  // 페이지 텍스트에서 URL 추가 추출
  if (!spec.endpoint) {
    const pageText = await page.evaluate(() => document.body.innerText);
    const urlMatch = pageText.match(/https?:\/\/openapi\.openfiscaldata\.go\.kr\/([^\s?\n]+)/);
    if (urlMatch) {
      spec.endpoint = `https://openapi.openfiscaldata.go.kr/${urlMatch[1]}`;
      spec.apiCode = urlMatch[1];
    }
  }

  return spec;
}

// ── 다음 페이지 버튼 클릭 ────────────────────────────────────
async function goNextPage(page) {
  const clicked = await page.evaluate(() => {
    // 페이지 하단 페이지네이션에서 "다음" 버튼 찾기
    const btns = [...document.querySelectorAll('a, button')];
    const nextBtn = btns.find(b => {
      const txt = b.innerText?.trim();
      const label = b.getAttribute('aria-label') ?? '';
      return txt === '다음' || label === '다음' || txt === '>' ;
    });
    if (nextBtn) {
      nextBtn.click();
      return true;
    }
    return false;
  });
  if (clicked) await waitLoading(page, 2000);
  return clicked;
}

// ── 현재 페이지 번호 확인 ─────────────────────────────────────
async function getCurrentPageNum(page) {
  return page.evaluate(() => {
    // 활성화된 페이지 번호 버튼 찾기
    const active = document.querySelector('.active a, .on a, [aria-current="page"], .cur a');
    return active ? parseInt(active.innerText.trim()) : -1;
  });
}

// ── 메인 ──────────────────────────────────────────────────────
async function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  // 이미 추출된 결과가 있으면 이어서 작업
  const allSpecs = existsSync(OUT_FILE)
    ? JSON.parse(readFileSync(OUT_FILE, 'utf8'))
    : [];
  const doneNames = new Set(allSpecs.map(s => s.name));
  if (doneNames.size > 0) {
    console.log(`📂 기존 결과 로드: ${doneNames.size}개 완료\n`);
  }

  const browser = await chromium.launch({
    headless: false,
    executablePath: CHROME,
    args: ['--start-maximized'],
  });
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();

  let totalProcessed = allSpecs.length;
  let listPageNum = 1;

  try {
    console.log('[시작] 열린재정 OpenAPI 목록 접속 중...');
    await page.goto(LIST_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await waitLoading(page);
    console.log('✓ 로드 완료\n');

    while (true) {
      const rowCount = await getRowCount(page);
      console.log(`── 목록 페이지 ${listPageNum} (${rowCount}개 행) ──`);

      if (rowCount === 0) {
        console.log('  행 없음. 종료.');
        break;
      }

      let processedThisPage = 0;

      for (let i = 0; i < rowCount; i++) {
        // 매번 목록 페이지로 돌아온 후 행을 다시 읽어야 함
        const apiName = await getRowName(page, i);
        if (!apiName) {
          console.log(`  [${i + 1}/${rowCount}] 이름 없음, 건너뜀`);
          continue;
        }

        if (doneNames.has(apiName)) {
          console.log(`  [${i + 1}/${rowCount}] "${apiName}" — 이미 완료, 건너뜀`);
          continue;
        }

        console.log(`  [${i + 1}/${rowCount}] "${apiName}" 클릭 중...`);

        const clicked = await clickRow(page, i);
        if (!clicked) {
          console.log(`    ⚠️ 클릭 실패, 건너뜀`);
          continue;
        }

        // 상세 페이지로 이동 대기
        await page.waitForTimeout(1500);
        const currentUrl = page.url();

        if (currentUrl === LIST_URL || currentUrl.includes('UOPKODSA06')) {
          // 페이지 이동 안 됨 - 다른 방식으로 시도
          console.log(`    ⚠️ 페이지 이동 안 됨`);
          continue;
        }

        const spec = await extractSpec(page, apiName);
        console.log(`    ✓ endpoint: ${spec.endpoint || '없음'}`);
        console.log(`    ✓ searchParams: ${spec.searchParams.length}개 (${spec.searchParams.map(p => p.name).join(', ') || '없음'})`);

        allSpecs.push(spec);
        doneNames.add(apiName);
        totalProcessed++;
        processedThisPage++;

        // 중간 저장
        writeFileSync(OUT_FILE, JSON.stringify(allSpecs, null, 2));

        // 목록 페이지로 돌아가기
        await page.goto(LIST_URL, { waitUntil: 'networkidle', timeout: 30000 });
        await waitLoading(page);

        // 같은 목록 페이지로 복귀 (페이지 번호 맞추기)
        for (let p = 1; p < listPageNum; p++) {
          await goNextPage(page);
        }
      }

      console.log(`  → 이번 페이지 처리: ${processedThisPage}개 (누적 ${totalProcessed}개)\n`);

      // 다음 페이지로
      const moved = await goNextPage(page);
      if (!moved) {
        console.log('다음 페이지 없음. 전체 완료!');
        break;
      }
      listPageNum++;
    }

  } finally {
    await browser.close();
  }

  // 최종 저장
  writeFileSync(OUT_FILE, JSON.stringify(allSpecs, null, 2));

  console.log(`\n✅ 완료! ${allSpecs.length}개 API 스펙 저장 → _workspace/all-api-specs.json`);
  console.log(`   endpoint 확보: ${allSpecs.filter(s => s.endpoint).length}/${allSpecs.length}`);
  console.log(`   searchParams 확보: ${allSpecs.filter(s => s.searchParams.length > 0).length}/${allSpecs.length}`);
}

main().catch(console.error);
