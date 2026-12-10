// Search Console 실적 내보내기(zip 또는 압축 푼 폴더)로 월간 리포트(마크다운)를 만든다.
// 사용: node scripts/seo-report.mjs <현재.zip|폴더> [기준.zip|폴더] > report.md
// 내보내기 zip은 한글 파일 이름에 UTF-8 표시가 없어 이름이 깨지므로, 이름 대신 CSV 머리글로 표를 구분한다.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

export function readZip(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('zip 끝 레코드를 찾지 못했어요');
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const files = new Map();
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28), extra = buf.readUInt16LE(at + 30), comment = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + nameLength).toString('latin1');
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error(`지원하지 않는 압축 방식 ${method}`);
    files.set(`${i}:${name}`, method === 8 ? zlib.inflateRawSync(data) : data);
    at += 46 + nameLength + extra + comment;
  }
  return files;
}

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(Boolean));
}

const KINDS = { queries: /^(인기 검색어|Top queries)$/, pages: /^(인기 페이지|Top pages)$/, chart: /^(날짜|Date)$/, devices: /^(기기|Device)$/, countries: /^(국가|Country)$/ };
const num = value => Number(String(value).replace(/,/g, '')) || 0;

export function classify(tables) {
  const out = { queries: [], pages: [], chart: [], devices: [], countries: [] };
  for (const [head, ...rows] of tables) {
    const kind = head && Object.keys(KINDS).find(k => KINDS[k].test(head[0].trim()));
    if (!kind) continue;
    out[kind] = rows.map(([key, clicks, impressions, ctr, position]) => ({
      key, clicks: num(clicks), impressions: num(impressions), ctr: num(String(ctr).replace('%', '')) / 100, position: num(position)
    }));
  }
  return out;
}

export function loadExport(p) {
  const buffers = fs.statSync(p).isDirectory()
    ? fs.readdirSync(p).filter(f => f.endsWith('.csv')).map(f => fs.readFileSync(path.join(p, f)))
    : [...readZip(fs.readFileSync(p)).values()];
  return classify(buffers.map(buf => parseCsv(buf.toString('utf8'))));
}

const short = key => key.replace(/^https:\/\/naver1\.cloud/, '') || '/';
const pct = value => `${(value * 100).toFixed(2)}%`;
const signed = (value, digits = 0) => (value > 0 ? '+' : '') + value.toFixed(digits);
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- ').join('|')}|`, ...rows.map(r => `| ${r.join(' | ')} |`)].join('\n');
const rowsOf = list => list.map(r => [short(r.key), r.clicks, r.impressions, pct(r.ctr), r.position.toFixed(1)]);

export function buildReport(cur, base) {
  const clicks = cur.chart.reduce((s, r) => s + r.clicks, 0);
  const impressions = cur.chart.reduce((s, r) => s + r.impressions, 0);
  const position = impressions ? cur.chart.reduce((s, r) => s + r.position * r.impressions, 0) / impressions : 0;
  const days = cur.chart.length || 1;
  const out = ['# Search Console 리포트', ''];
  if (cur.chart.length) out.push(`기간: ${cur.chart[0].key} ~ ${cur.chart[cur.chart.length - 1].key} (${cur.chart.length}일)`, '');
  out.push(table(['', '클릭', '노출', 'CTR', '평균 순위'], [['합계', clicks, impressions, impressions ? pct(clicks / impressions) : '—', position.toFixed(1)]]));
  out.push('', `하루 평균 클릭 ${(clicks / days).toFixed(1)} · 노출 ${(impressions / days).toFixed(1)}`, '');
  const head = ['', '클릭', '노출', 'CTR', '순위'];
  out.push('## 상위 검색어', '', table(['검색어', ...head.slice(1)], rowsOf(cur.queries.slice(0, 15))), '');
  out.push('## 상위 페이지', '', table(['페이지', ...head.slice(1)], rowsOf(cur.pages.slice(0, 15))), '');
  const both = [...cur.pages, ...cur.queries];
  const titleFix = both.filter(r => r.position <= 10 && r.impressions >= 20 && r.ctr < 0.02);
  const bodyFix = both.filter(r => r.impressions >= 50 && r.position > 20);
  out.push('## 기회', '', '### 제목·설명 손볼 후보 (순위 10 이내, 노출 20 이상, CTR 2% 미만)', '',
    titleFix.length ? table(['페이지·검색어', ...head.slice(1)], rowsOf(titleFix)) : '없음', '',
    '### 본문 보강 후보 (노출 50 이상, 순위 20 밖)', '',
    bodyFix.length ? table(['페이지·검색어', ...head.slice(1)], rowsOf(bodyFix)) : '없음', '');
  if (base) {
    const before = new Map(base.pages.map(r => [r.key, r]));
    const keys = [...new Set([...cur.pages.map(r => r.key), ...base.pages.map(r => r.key)])];
    const rows = keys.map(key => {
      const now = cur.pages.find(r => r.key === key), was = before.get(key);
      const d = (field, digits) => signed((now?.[field] || 0) - (was?.[field] || 0), digits);
      return [short(key), d('clicks'), d('impressions'), now && was ? signed((now.ctr - was.ctr) * 100, 2) : '—', now && was ? signed(now.position - was.position, 1) : '—', now?.clicks || 0];
    }).sort((a, b) => b[5] - a[5]).map(r => r.slice(0, 5));
    out.push('## 기준 대비 (페이지)', '', '순위는 음수가 좋아진 것입니다.', '', table(['페이지', 'Δ클릭', 'Δ노출', 'ΔCTR(%p)', 'Δ순위'], rows), '');
  }
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [current, baseline] = process.argv.slice(2);
  if (!current) { console.error('사용: node scripts/seo-report.mjs <현재.zip|폴더> [기준.zip|폴더]'); process.exit(1); }
  console.log(buildReport(loadExport(current), baseline ? loadExport(baseline) : undefined));
}
