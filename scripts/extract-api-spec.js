// scripts/extract-api-spec.js
// 열린재정 OpenAPI 목록 내 검색 → 정확한 항목 클릭 → 명세 추출

import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = join(__dirname, '../_workspace');
const BASE = 'https://www.openfiscaldata.go.kr';
const LIST_URL = `${BASE}/op/ko/ds/UOPKODSA06`;
const SEARCH_KEYWORD = '분야별 프로그램 예산';

async function waitForGrid(page) {
  await page.waitForFunction(() => {
    const imgs = [...document.querySelectorAll('img')];
    const loading = imgs.find(img => img.src?.includes('waitimage') || img.src?.includes('loading'));
    return !loading || window.getComputedStyle(loading).display === 'none';
  }, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2500);
}

async function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  const browser = await chromium.launch({
    headless: false,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--start-maximized'],
  });
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();

  try {
    // ── 1. OpenAPI 목록 페이지 접속 ───────────────────────
    console.log(`[1] OpenAPI 목록 페이지 접속 중...`);
    await page.goto(LIST_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await waitForGrid(page);
    console.log(`    ✓ 로드 완료`);

    // 스크린샷 — 초기 상태
    await page.screenshot({ path: join(OUTPUT_DIR, '01-list-page.png') });

    // ── 2. OpenAPI 목록 내 검색창 찾아서 입력 ────────────
    console.log(`\n[2] OpenAPI 목록 내 검색창에 "${SEARCH_KEYWORD}" 입력 중...`);

    // 검색창 후보들 시도
    // 헤더 검색 제외 — 본문 영역(#content, .content, main)에서 검색창 찾기
    const searchInput = await page.evaluateHandle(() => {
      // 헤더/네비게이션 제외하고 본문 내 input 찾기
      const contentArea = document.querySelector('#content, .contents, main, .cont_wrap, #wrap');
      const inputs = (contentArea ?? document).querySelectorAll('input[type="text"]');
      for (const input of inputs) {
        // 헤더 안에 있는 input 제외
        const inHeader = input.closest('header, nav, #header, .header, #gnb, .gnb');
        if (!inHeader && input.offsetWidth > 0) return input;
      }
      return null;
    });

    const inputEl = searchInput.asElement();
    if (!inputEl) {
      console.log('    ⚠️ 본문 내 검색창 없음');
      const text = await page.evaluate(() => document.body.innerText);
      writeFileSync(join(OUTPUT_DIR, 'list-page-text.txt'), text);
      await browser.close();
      return;
    }
    console.log('    ✓ 본문 내 검색창 발견');

    await inputEl.click();
    await inputEl.fill(SEARCH_KEYWORD);

    // 검색 버튼 클릭 (본문 내에서만)
    const searchBtn = await page.evaluateHandle(() => {
      const contentArea = document.querySelector('#content, .contents, main, .cont_wrap, #wrap');
      const btns = (contentArea ?? document).querySelectorAll('button, input[type="submit"]');
      for (const btn of btns) {
        const inHeader = btn.closest('header, nav, #header, .header, #gnb, .gnb');
        if (!inHeader && (btn.innerText?.includes('검색') || btn.type === 'submit')) return btn;
      }
      return null;
    });

    const btnEl = searchBtn.asElement();
    if (btnEl) {
      await btnEl.click();
    } else {
      await page.keyboard.press('Enter');
    }

    await waitForGrid(page);
    await page.screenshot({ path: join(OUTPUT_DIR, '02-search-result.png') });
    console.log(`    ✓ 검색 완료`);

    // ── 3. 검색 결과에서 정확한 재정데이터명 클릭 ────────
    console.log(`\n[3] "${SEARCH_KEYWORD}"와 일치하는 항목 찾기...`);

    const pageText = await page.evaluate(() => document.body.innerText);
    writeFileSync(join(OUTPUT_DIR, 'search-result-text.txt'), pageText);

    // 정확히 일치하는 텍스트를 가진 클릭 가능 요소 찾기
    const clicked = await page.evaluate((keyword) => {
      // 모든 클릭 가능한 요소 탐색
      const candidates = document.querySelectorAll('a, td, div[role="gridcell"], span, li');
      for (const el of candidates) {
        const text = el.innerText?.trim();
        if (text === keyword || text?.includes(keyword)) {
          // 실제 클릭 가능한지 확인
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            el.click();
            return { found: true, text: text?.slice(0, 80), tag: el.tagName };
          }
        }
      }
      return { found: false };
    }, SEARCH_KEYWORD);

    if (clicked.found) {
      console.log(`    ✓ 클릭 성공: "${clicked.text}" (${clicked.tag})`);
      await page.waitForTimeout(1000);
      await waitForGrid(page);
    } else {
      console.log(`    ⚠️ 정확 일치 없음 — 페이지 텍스트 확인`);
      console.log(pageText.slice(0, 2000));
      await browser.close();
      return;
    }

    // ── 4. 상세 페이지 내용 추출 ──────────────────────────
    const detailUrl = page.url();
    console.log(`\n[4] 상세 페이지: ${detailUrl}`);
    await page.screenshot({ path: join(OUTPUT_DIR, '03-detail-page.png') });

    const detailText = await page.evaluate(() => document.body.innerText);
    writeFileSync(join(OUTPUT_DIR, 'detail-text.txt'), detailText);
    console.log('\n--- 상세 페이지 내용 ---');
    console.log(detailText.slice(0, 5000));

    // ── 5. 테이블(파라미터) 파싱 ─────────────────────────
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

    writeFileSync(join(OUTPUT_DIR, 'detail-tables.json'), JSON.stringify(tables, null, 2));
    console.log(`\n[5] 테이블 ${tables.length}개 추출`);
    tables.forEach((t, i) => {
      console.log(`\n  테이블 ${i + 1} 헤더: [${t.headers.join(' | ')}]`);
      t.rows.forEach(r => console.log(`    ${r.join(' | ')}`));
    });

  } finally {
    await browser.close();
  }
}

main().catch(console.error);
