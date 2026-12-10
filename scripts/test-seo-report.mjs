// scripts/seo-report.mjs 점검: Search Console 내보내기 zip을 메모리에서 만들어 읽고, 표 분류·합계·기회·기준 대비를 확인한다.
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { readZip, parseCsv, classify, buildReport } from './seo-report.mjs';

// 내보내기 zip처럼 파일 이름을 UTF-8 표시 없이 넣는다(일부러 깨진 이름). 분류는 이름이 아니라 머리글로 한다.
function makeZip(files) {
  const locals = [], centrals = [];
  let offset = 0;
  files.forEach((text, i) => {
    const data = Buffer.from('﻿' + text, 'utf8');
    const packed = zlib.deflateRawSync(data);
    const name = Buffer.from([0xb0 + i, 0xcb, 0x2e, 0x63, 0x73, 0x76]);
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(packed.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, packed);
    centrals.push(central, name);
    offset += local.length + name.length + packed.length;
  });
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const chart = '날짜,클릭수,노출,CTR,게재 순위\r\n2026-11-01,1,20,5%,4\r\n2026-11-02,2,30,6.67%,6\r\n';
const queries = '인기 검색어,클릭수,노출,CTR,게재 순위\r\n"수행평가, 계산기",2,"1,234",0.16%,3.1\r\n';
const pages = '인기 페이지,클릭수,노출,CTR,게재 순위\r\nhttps://naver1.cloud/,3,40,7.5%,2\r\nhttps://naver1.cloud/target-score/,0,30,0%,5\r\n';
const basePages = '인기 페이지,클릭수,노출,CTR,게재 순위\r\nhttps://naver1.cloud/,1,30,3.33%,3\r\n';

// CSV: 따옴표 안 쉼표, 두 번 쓴 따옴표, CRLF
assert.deepEqual(parseCsv('a,"b, c","1,234"\r\n'), [['a', 'b, c', '1,234']]);
assert.deepEqual(parseCsv('"he said ""hi"""\n'), [['he said "hi"']]);
assert.deepEqual(parseCsv('﻿날짜,클릭수\n'), [['날짜', '클릭수']]);

// zip: 압축 해제(방법 8)와 이름 무시
const files = [...readZip(makeZip([chart, queries, pages])).values()];
assert.equal(files.length, 3);
const cur = classify(files.map(buf => parseCsv(buf.toString('utf8'))));
assert.equal(cur.chart.length, 2);
assert.equal(cur.queries[0].key, '수행평가, 계산기');
assert.equal(cur.queries[0].impressions, 1234);
assert.equal(cur.pages[1].ctr, 0);
assert.equal(cur.pages[0].ctr, 0.075);

// 리포트: 차트 합계, 기회(순위 10 이내·노출 20 이상·CTR 2% 미만), 기준 대비 클릭 변화
const report = buildReport(cur);
assert.match(report, /\| 합계 \| 3 \| 50 \|/);
assert.match(report, /2026-11-01 ~ 2026-11-02/);
assert.match(report.split('## 기회')[1], /\/target-score\//);
const base = classify([parseCsv(basePages)]);
assert.match(buildReport(cur, base), /\| \/ \| \+2 \|/);

console.log('GSC 리포트 자체 점검 통과');
