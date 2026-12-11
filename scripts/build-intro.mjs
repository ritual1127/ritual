// 서비스 소개서 PDF 2종을 굽는다: docs/intro/detail.html → service-intro.pdf, docs/intro/summary.html → service-intro-summary.pdf
// 실행: node scripts/build-intro.mjs (크롬이 기본 위치가 아니면 CHROME=경로)
import { readFileSync, writeFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const chrome = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const now = new Date();
const values = {
  date_dot: `${now.getFullYear()}. ${now.getMonth() + 1}. ${now.getDate()}.`,
  guides: readdirSync(resolve(root, 'blog'), { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(resolve(root, 'blog', d.name, 'index.html'))).length,
  kb: readdirSync(resolve(root, 'scripts/kb')).reduce((n, f) => n + (readFileSync(resolve(root, 'scripts/kb', f), 'utf8').match(/^Q:/gm) || []).length, 0),
  pages: (readFileSync(resolve(root, 'sitemap.xml'), 'utf8').match(/<loc>/g) || []).length,
};

// 요약본의 앱 아이콘은 사이트 styles.css의 규칙을 그대로 가져와 색과 기호를 맞춘다.
const css = readFileSync(resolve(root, 'styles.css'), 'utf8');
const appIcons = [
  ...css.matchAll(/^\.app-icon(::after)? \{[\s\S]*?^\}/gm),
  ...css.matchAll(/^\[data-app="\w+"\] \{.*\}$/gm),
].map(m => m[0]).join('\n');

for (const [src, out] of [['detail.html', 'service-intro.pdf'], ['summary.html', 'service-intro-summary.pdf']]) {
  const html = readFileSync(resolve(root, 'docs/intro', src), 'utf8')
    .replace(/\{\{(\w+)\}\}/g, (_, key) => { if (!(key in values)) throw new Error(`모르는 값: ${key}`); return values[key]; })
    .replace('/*{{app-icons}}*/', appIcons);
  const tmp = resolve(root, 'docs/intro', `.build-${src}`);
  writeFileSync(tmp, html);
  try {
    execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=8000',
      `--print-to-pdf=${resolve(root, out)}`, pathToFileURL(tmp).href], { stdio: 'pipe' });
  } finally { rmSync(tmp, { force: true }); }
  console.log(`${out} 만듦`);
}
console.log(values);
