// scripts/capture-network.js
// 열린재정 API 상세 페이지에서 XHR/fetch 요청 캡처
//
// 실행: node scripts/capture-network.js
// 결과: _workspace/network-capture.json

import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = join(__dirname, '../_workspace');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// 테스트할 상세 페이지 — 이미 알고 있는 API 하나 선택
const LIST_URL = 'https://www.openfiscaldata.go.kr/op/ko/ds/UOPKODSA06';

async function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  const browser = await chromium.launch({
    headless: false,
    executablePath: CHROME,
    args: ['--start-maximized'],
  });
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();

  const captured = [];

  // 모든 요청 인터셉트
  page.on('request', req => {
    const url = req.url();
    const method = req.method();
    const type = req.resourceType();
    if (['xhr', 'fetch'].includes(type) || url.includes('ajax') || url.includes('api') || url.includes('.json') || url.includes('data')) {
      captured.push({
        type: 'request',
        resourceType: type,
        method,
        url,
        headers: req.headers(),
        postData: req.postData(),
      });
      console.log(`[REQ] ${type} ${method} ${url}`);
    }
  });

  page.on('response', async res => {
    const url = res.url();
    const type = res.request().resourceType();
    if (['xhr', 'fetch'].includes(type) || url.includes('ajax') || url.includes('api')) {
      let body = '';
      try {
        body = await res.text();
        if (body.length > 2000) body = body.slice(0, 2000) + '...[truncated]';
      } catch {}

      const entry = captured.find(c => c.type === 'request' && c.url === url);
      if (entry) {
        entry.responseStatus = res.status();
        entry.responseBody = body;
        entry.responseHeaders = res.headers();
      } else {
        captured.push({
          type: 'response',
          resourceType: type,
          url,
          responseStatus: res.status(),
          responseBody: body,
        });
      }
      console.log(`[RES] ${res.status()} ${url.slice(0, 100)}`);
    }
  });

  try {
    console.log('[1] 목록 페이지 접속...');
    await page.goto(LIST_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(3000);

    console.log('\n[2] 첫 번째 행 클릭...');
    // 첫 번째 API 행 클릭
    const clicked = await page.evaluate(() => {
      const rows = document.querySelectorAll('table tbody tr');
      for (const row of rows) {
        const a = row.querySelector('a');
        const td = row.querySelector('td');
        const text = (a || td)?.innerText?.trim();
        if (text && text.length > 2 && !/^\d+$/.test(text)) {
          (a || td).click();
          return text;
        }
      }
      return null;
    });
    console.log(`   클릭: "${clicked}"`);

    await page.waitForTimeout(5000);
    const detailUrl = page.url();
    console.log(`[3] 상세 URL: ${detailUrl}`);

    // 상세 페이지에서도 추가 대기
    await page.waitForTimeout(3000);

  } finally {
    writeFileSync(join(OUTPUT_DIR, 'network-capture.json'), JSON.stringify(captured, null, 2));
    console.log(`\n[완료] ${captured.length}개 요청 캡처 → _workspace/network-capture.json`);

    // XHR/fetch 요청만 요약
    const apiReqs = captured.filter(c => ['xhr', 'fetch'].includes(c.resourceType));
    console.log(`\n── XHR/Fetch 요청 요약 (${apiReqs.length}개) ──`);
    apiReqs.forEach((r, i) => {
      console.log(`${i+1}. ${r.method} ${r.url}`);
      if (r.postData) console.log(`   POST: ${r.postData.slice(0, 200)}`);
      if (r.responseBody) console.log(`   응답: ${r.responseBody.slice(0, 150)}`);
    });

    await browser.close();
  }
}

main().catch(console.error);
