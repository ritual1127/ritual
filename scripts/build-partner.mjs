// 광고 글 만들기: scripts/partner/<주소>.txt(틀에 맞춘 글) → /partner/<주소>/, 광고 탭의 글 목록, sitemap.
// 광고 만들기 화면이 보내 주는 글을 그대로 파일로 저장하면 된다. 사진은 /partner/<주소>/에 넣고 글에서 한 줄로 부른다:
//   대표 사진: cover.webp            (1200x400)
//   사진: home.webp 1200x675 | 설명   (소제목 아래 아무 줄)
// 실행: node scripts/build-partner.mjs [글 폴더] [내보낼 폴더]   (둘 다 비우면 진짜 사이트)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const from = path.resolve(process.argv[2] || path.join(root, 'scripts/partner')), out = path.resolve(process.argv[3] || root);
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const { partnerPost, partnerArticle, partnerSafe: safe } = vm.runInNewContext(`${read(path.join(root, 'partner/article.js'))};({ partnerPost, partnerArticle, partnerSafe })`);

const tab = read(path.join(root, 'partner/index.html'));
const posts = (fs.existsSync(from) ? fs.readdirSync(from) : []).filter(f => f.endsWith('.txt')).map(f => ({ slug: f.slice(0, -4), ...partnerPost(read(path.join(from, f))) })).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

for (const post of posts) {
  for (const key of ['name', 'text', 'url', 'date', 'intro']) if (!post[key]) throw new Error(`${post.slug}: ${key} 없음`);
  if (!/^https:\/\//.test(post.url)) throw new Error(`${post.slug}: https 링크가 아님`);
  const dir = path.join(out, 'partner', post.slug), url = `https://gradecal.kr/partner/${post.slug}/`;
  const title = `${post.name}, ${post.text}`, about = post.intro.split('\n')[0], html = partnerArticle(post);
  for (const [, src] of html.matchAll(/<img src="([^"]+)"/g)) if (!fs.existsSync(path.join(dir, src))) throw new Error(`${post.slug}: 사진 없음 ${src}`);
  const data = { '@context': 'https://schema.org', '@type': 'Article', headline: title, description: about, datePublished: post.date, image: post.cover ? url + post.cover : 'https://gradecal.kr/og.png', inLanguage: 'ko-KR', mainEntityOfPage: url, isPartOf: { '@id': 'https://gradecal.kr/#website' } };
  const set = (page, pattern, value) => page.replace(pattern, (_, before) => before + safe(value));
  let page = tab.slice(0, tab.indexOf('<main')).replaceAll('="../', '="../../').replaceAll('https://gradecal.kr/partner/', url);
  page = set(page, /(<title>)[^<]*/, `${title} | 성적 계산기`);
  for (const key of ['name="description"', 'property="og:description"', 'name="twitter:description"']) page = set(page, new RegExp(`(<meta ${key} content=")[^"]*`), about);
  for (const key of ['property="og:title"', 'name="twitter:title"']) page = set(page, new RegExp(`(<meta ${key} content=")[^"]*`), title);
  page = page.replace(/(<script type="application\/ld\+json">).*?(?=<\/script>)/s, (_, before) => before + JSON.stringify(data).replace(/</g, '\\u003c'));
  page += `<main id="main" class="page page-narrow article">
    <article class="prose">
      <a class="back-link" href="/partner/">← 광고·제휴</a>
      ${html}
    </article>
  </main>

  ${tab.slice(tab.indexOf('<footer')).replaceAll('="../', '="../../')}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page);
}

const cards = posts.map(post => `<a class="partner is-tall" href="/partner/${post.slug}/"><span class="partner-text"><b>${safe(post.name)}</b><span>${safe(post.text)}</span><i>글 읽기</i></span>${post.cover ? `<picture class="partner-pic"><img src="/partner/${post.slug}/${safe(post.cover)}" alt="" width="1200" height="400" loading="lazy"></picture>` : ''}</a>`);
const list = cards.length ? `
    <section class="topic" aria-labelledby="listTitle">
      <div class="topic-head"><h2 id="listTitle">소개 글</h2></div>
      <div class="partner-list">
        ${cards.join('\n        ')}
      </div>
    </section>
    ` : '';
fs.mkdirSync(path.join(out, 'partner'), { recursive: true });
fs.writeFileSync(path.join(out, 'partner/index.html'), tab.replace(/(<!--글 목록-->)[\s\S]*?(<!--\/글 목록-->)/, (_, a, b) => `${a}${list}${b}`));

const mapFile = path.join(out, 'sitemap.xml');
if (fs.existsSync(mapFile)) {
  const map = read(mapFile).replace(/  <url><loc>https:\/\/gradecal\.kr\/partner\/(?!new\/)[^<]+<\/loc>.*\n/g, '');
  fs.writeFileSync(mapFile, map.replace('</urlset>', `${posts.map(p => `  <url><loc>https://gradecal.kr/partner/${p.slug}/</loc><lastmod>${p.date}</lastmod><changefreq>yearly</changefreq><priority>0.3</priority></url>\n`).join('')}</urlset>`));
}
console.log(`광고 글 ${posts.length}편`);
