// scripts/generate-mcp-code.js
// all-api-specs.json → src/api/catalog.ts 자동 생성
//
// 실행: node scripts/generate-mcp-code.js
// 결과: src/api/catalog.ts (덮어쓰기)
//       _workspace/generated-catalog-preview.json (검토용 요약)

import { writeFileSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SPECS_FILE = join(__dirname, '../_workspace/all-api-specs.json');
const OUT_TS = join(__dirname, '../src/api/catalog.ts');
const PREVIEW_FILE = join(__dirname, '../_workspace/generated-catalog-preview.json');

// ── 카테고리 자동 분류 ───────────────────────────────────────────
function inferCategory(name, apiCode, endpoint) {
  const n = name.toLowerCase();
  const c = (apiCode ?? '').toLowerCase();
  const e = (endpoint ?? '').toLowerCase();

  // 예산
  if (/예산편성|추경/.test(n)) return 'budget';
  if (/expenditure|revenue|budget/.test(c) || /expenditure|revenue|budget/.test(e)) return 'budget';
  if (/세출|세입|총지출|총수입/.test(n) && /편성|계획/.test(n)) return 'budget';

  // 결산
  if (/결산/.test(n)) return 'settlement';
  if (/settlement|settled/.test(c) || /settlement/.test(e)) return 'settlement';
  if (/세계잉여금/.test(n)) return 'settlement';
  if (/재정상태표|재정운영표|순자산변동표|현금흐름표|성질별재정운영표/.test(n)) return 'settlement';
  if (/foac/.test(c) || /foac/.test(e)) return 'settlement';

  // 집행
  if (/집행|이월|불용/.test(n)) return 'execution';
  if (/vwfoem|foem/.test(c)) return 'execution';
  if (/월별.*수입|월별.*지출|일별.*수입|일별.*지출/.test(n)) return 'execution';
  if (/수입징수|수입운용|지출운용|지출집행/.test(n)) return 'execution';

  // 총사업비
  if (/총사업비/.test(n)) return 'project';
  if (/projectcost/.test(c)) return 'project';

  // 부담금
  if (/부담금/.test(n)) return 'levy';
  if (/levy/.test(c)) return 'levy';

  // 기금·채무·채권·국유재산·정부출자 → stats
  if (/채무|채권|부채|보증채무/.test(n)) return 'stats';
  if (/국유재산|정부출자|정부배당/.test(n)) return 'stats';
  if (/기금수입|기금운용|연기금투자풀/.test(n)) return 'stats';
  if (/재정증권|국가채권/.test(n)) return 'stats';

  // 중기재정·GFS → stats
  if (/중기.*재정|gfs|재정수지|재정상황/.test(n)) return 'stats';
  if (/opfi/.test(c)) return 'stats';

  // 재정수입·지출 추이 → stats
  if (/추이|구조|현황|분류/.test(n)) return 'stats';

  return 'stats';
}

// ── 이름 정리 (개행+설명 제거) ─────────────────────────────────
function cleanName(rawName) {
  return rawName.split('\n')[0].trim();
}

// ── 설명 추출 ────────────────────────────────────────────────────
function extractDesc(rawName, responseFields) {
  const lines = rawName.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length > 1) {
    // 두 번째 줄 이후가 설명
    return lines.slice(1).join(' ').slice(0, 100);
  }
  // responseFields에서 자동 생성
  if (responseFields && responseFields.length > 0) {
    const fieldNames = responseFields.slice(0, 5).map(f => f.name || f.id).filter(Boolean);
    return `응답 필드: ${fieldNames.join(', ')}${responseFields.length > 5 ? ' 등' : ''}`;
  }
  return '';
}

// ── apiCode 정규화 ───────────────────────────────────────────────
function resolveApiCode(spec) {
  if (spec.apiCode) return spec.apiCode;
  if (spec.endpoint) {
    const parts = spec.endpoint.split('/');
    return parts[parts.length - 1].split('?')[0];
  }
  return null;
}

// ── 파라미터 포맷 ────────────────────────────────────────────────
function formatParam(p) {
  const id = p.name ?? '';
  const desc = p.desc ?? '';
  return desc ? `${id}(${desc})` : id;
}

// ── TypeScript 문자열 이스케이프 ──────────────────────────────────
function escapeStr(s) {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
}

// ── 메인 ─────────────────────────────────────────────────────────
function main() {
  const raw = JSON.parse(readFileSync(SPECS_FILE, 'utf8'));
  console.log(`📂 스펙 로드: ${raw.length}개`);

  // endpoint 없는 항목 제외 (사용 불가)
  const specs = raw.filter(s => s.endpoint || s.apiCode);
  console.log(`   endpoint 있는 항목: ${specs.length}개`);

  // 중복 apiCode 처리: 같은 코드가 여러 개면 index 붙임
  const codeCount = {};
  const entries = [];

  for (const spec of specs) {
    const rawCode = resolveApiCode(spec);
    if (!rawCode) continue;

    const name = cleanName(spec.name);
    const desc = extractDesc(spec.name, spec.responseFields);
    const category = inferCategory(name, rawCode, spec.endpoint);

    const requiredParams = (spec.searchParams ?? [])
      .filter(p => p.required)
      .map(formatParam);

    const optionalParams = (spec.searchParams ?? [])
      .filter(p => !p.required)
      .map(formatParam);

    // 유니크 코드 보장
    if (!codeCount[rawCode]) codeCount[rawCode] = 0;
    codeCount[rawCode]++;
    const code = codeCount[rawCode] > 1 ? `${rawCode}_${codeCount[rawCode]}` : rawCode;

    entries.push({ code, name, category, desc, requiredParams, optionalParams, endpoint: spec.endpoint });
  }

  // 카테고리별 정렬
  const ORDER = ['budget', 'settlement', 'execution', 'project', 'levy', 'stats'];
  entries.sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category));

  // 카테고리별 카운트
  const catCount = {};
  for (const e of entries) catCount[e.category] = (catCount[e.category] ?? 0) + 1;
  console.log('\n카테고리별 항목 수:');
  Object.entries(catCount).forEach(([k, v]) => console.log(`  ${k}: ${v}개`));

  // ── TypeScript 코드 생성 ──────────────────────────────────────
  let ts = `// src/api/catalog.ts
// ⚠️  이 파일은 scripts/generate-mcp-code.js로 자동 생성됩니다.
// ⚠️  직접 편집하지 마세요. 스펙 수정 후 generate-mcp-code.js를 다시 실행하세요.
// 생성일시: ${new Date().toISOString()}
// 항목 수: ${entries.length}개

export type FiscalCategory = "budget" | "settlement" | "execution" | "stats" | "project" | "levy";
export type FiscalSource = "openfiscal";

export interface CatalogEntry {
  readonly code: string;
  readonly name: string;
  readonly category: FiscalCategory;
  readonly source: FiscalSource;
  readonly description: string;
  readonly requiredParams: string[];
  readonly optionalParams: string[];
}

export const FISCAL_CATALOG: readonly CatalogEntry[] = [
`;

  let currentCat = null;
  const CAT_LABELS = {
    budget: '예산',
    settlement: '결산·재무제표',
    execution: '집행',
    project: '총사업비',
    levy: '부담금',
    stats: '재정통계',
  };

  for (const e of entries) {
    if (e.category !== currentCat) {
      currentCat = e.category;
      ts += `  // ── ${CAT_LABELS[currentCat] ?? currentCat} ${'─'.repeat(60 - (CAT_LABELS[currentCat] ?? currentCat).length)}\n`;
    }
    ts += `  {\n`;
    ts += `    code: "${escapeStr(e.code)}",\n`;
    ts += `    name: "${escapeStr(e.name)}",\n`;
    ts += `    category: "${e.category}",\n`;
    ts += `    source: "openfiscal",\n`;
    ts += `    description: "${escapeStr(e.desc)}",\n`;
    ts += `    requiredParams: [${e.requiredParams.map(p => `"${escapeStr(p)}"`).join(', ')}],\n`;
    ts += `    optionalParams: [${e.optionalParams.map(p => `"${escapeStr(p)}"`).join(', ')}],\n`;
    ts += `  },\n`;
  }

  ts += `];\n\n`;

  ts += `export function searchCatalog(opts: {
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
`;

  writeFileSync(OUT_TS, ts, 'utf8');
  console.log(`\n✅ catalog.ts 생성 완료 → src/api/catalog.ts (${entries.length}개 항목)`);

  // 검토용 JSON
  const preview = entries.map(e => ({
    code: e.code,
    name: e.name,
    category: e.category,
    requiredParams: e.requiredParams,
    optionalParams: e.optionalParams,
    endpoint: e.endpoint,
  }));
  writeFileSync(PREVIEW_FILE, JSON.stringify(preview, null, 2), 'utf8');
  console.log(`   검토용 JSON → _workspace/generated-catalog-preview.json`);

  // 중복 코드 경고
  const dupes = Object.entries(codeCount).filter(([, v]) => v > 1);
  if (dupes.length > 0) {
    console.log(`\n⚠️  중복 코드 (suffix 추가됨):`);
    dupes.forEach(([code, cnt]) => console.log(`   ${code}: ${cnt}회`));
  }
}

main();
