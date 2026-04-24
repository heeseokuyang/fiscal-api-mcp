// scripts/find-detail-endpoint.js
// 열린재정 API 상세 페이지에서 실제 네트워크 요청 엔드포인트 캡처

import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = join(__dirname, '../_workspace');

// 첫 번째 API (odtId: 0754F30NJD22E4T047346LC08 = 재정수입구조)
const DETAIL_URL = 'https://www.openfiscaldata.go.kr/op/ko/ds/UOPKODSA07?odtId=0754F30NJD22E4T047346LC08';

async function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  const browser = await chromium.launch({
    headless: false,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  });

  const page = await browser.newPage();
  const allResponses = [];

  // 모든 네트워크 응답 캡처
  page.on('response', async res => {
    const url = res.url();
    const ct = res.headers()['content-type'] ?? '';
    if (url.includes('openfiscaldata')) {
      try {
        const body = ct.includes('json') ? await res.json() : await res.text();
        allResponses.push({ url, method: res.request().method(), status: res.status(), body });
        console.log(`  [${res.status()}] ${url}`);
      } catch {}
    }
  });

  console.log('🔍 상세 페이지 접속 중...');
  await page.goto(DETAIL_URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(3000);

  // 저장
  writeFileSync(join(OUTPUT_DIR, 'detail-network.json'), JSON.stringify(allResponses, null, 2));
  console.log(`\n📁 ${allResponses.length}개 요청 캡처 완료 → _workspace/detail-network.json`);

  // JSON 응답만 요약 출력
  const jsonResponses = allResponses.filter(r => typeof r.body === 'object');
  console.log('\n📋 JSON 응답 목록:');
  jsonResponses.forEach(r => {
    const keys = Object.keys(r.body ?? {}).slice(0, 5).join(', ');
    console.log(`  ${r.url}`);
    console.log(`    keys: ${keys}`);
  });

  await browser.close();
}

main().catch(console.error);
