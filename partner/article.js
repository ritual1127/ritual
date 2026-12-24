// 광고 글의 틀. 광고 만들기 화면(/partner/new/)의 양식·미리보기와 scripts/build-partner.mjs(글 페이지 만들기)가 같이 쓴다.
// 소제목, 모양, 글자 수, 안내. 글자 수를 다 채워도 문의 창 한도(2,000자)에 들어간다.
const PARTNER_PARTS = {
  intro: ['어떤 서비스예요', 'p', 500, '무엇을 하는 서비스인지, 어디서 열 수 있는지 서너 문장으로 적어요'],
  steps: ['이렇게 써요', 'ol', 300, '처음 쓰는 순서를 한 줄에 하나씩 적어요'],
  good: ['이런 점이 좋아요', 'ul', 300, '한 줄에 하나씩, 세 가지쯤 적어요'],
  know: ['알아 두면 좋아요', 'ul', 200, '아쉬운 점이나 쓸 때 조건을 한 줄에 하나씩 적어요'],
  fit: ['이런 분께 맞아요', 'p', 200, '어떤 사람이 쓰면 좋은지 한두 문장으로 적어요'],
};
const PARTNER_FIELDS = { name: '이름', text: '한 줄 소개', url: '링크', cover: '대표 사진', date: '게시', notice: '표시' };
const partnerSafe = value => String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 값 → 틀에 맞춘 글. 제안으로 보내는 글이자 scripts/partner/에 파일로 저장하는 글이다.
function partnerText(post) {
  const fields = Object.entries(PARTNER_FIELDS).filter(([key]) => post[key]).map(([key, label]) => `${label}: ${post[key]}`);
  const parts = Object.entries(PARTNER_PARTS).filter(([key]) => post[key]).map(([key, [title]]) => `[${title}]\n${post[key].trim()}`);
  return [fields.join('\n'), ...parts].join('\n\n');
}

// 틀에 맞춘 글 → 값. AI가 소제목에 #이나 *를 붙이거나 [ ]를 빼도 알아본다.
function partnerPost(source) {
  const post = {};
  let part;
  for (const line of source.replace(/\r/g, '').split('\n')) {
    const title = line.replace(/^[#*\s[]+|[\]*\s?:]+$/g, ''), found = Object.keys(PARTNER_PARTS).find(key => PARTNER_PARTS[key][0] === title);
    const field = !part && Object.entries(PARTNER_FIELDS).find(([, label]) => line.startsWith(`${label}: `));
    if (found) post[part = found] = '';
    else if (part) post[part] += `${line}\n`;
    else if (field) post[field[0]] = line.slice(field[1].length + 2).trim();
  }
  for (const key of Object.keys(PARTNER_PARTS)) if (key in post) post[key] = post[key].trim();
  return post;
}

// 값 → 블로그 글(제목부터). 상대가 적은 글자는 모두 글자로만 들어간다.
function partnerArticle(post) {
  const safe = partnerSafe;
  const link = (label, cls = '') => `<a${cls}${/^https:\/\//.test(post.url) ? ` href="${safe(post.url)}" target="_blank" rel="sponsored noopener"` : ''}>${safe(label)}</a>`;
  const parts = Object.entries(PARTNER_PARTS).map(([key, [title, tag]]) => {
    const shots = [], lines = [];
    for (const line of (post[key] || '').split('\n').map(s => s.trim()).filter(Boolean)) {
      const shot = /^사진: *(\S+) (\d+)x(\d+) *\| *(.+)$/.exec(line);
      if (shot) shots.push(`<figure class="shot"><img src="${safe(shot[1])}" alt="${safe(shot[4])}" width="${shot[2]}" height="${shot[3]}" loading="lazy"><figcaption>${safe(shot[4])}</figcaption></figure>`);
      else lines.push(safe(line.replace(/^(\d+[.)]|[-•*])\s+/, '')));
    }
    if (!lines.length && !shots.length) return '';
    const body = tag === 'p' ? lines.map((line, i) => `<p${key === 'intro' && !i ? ' class="article-lead"' : ''}>${line}</p>`).join('') : `<${tag}>${lines.map(line => `<li>${line}</li>`).join('')}</${tag}>`;
    return `<section data-part="${key}">${key === 'intro' ? '' : `<h2>${title}</h2>`}${body}${shots.join('')}</section>`;
  });
  return `<h1>${safe(post.name)}, <span>${safe(post.text)}</span></h1>
      <p class="updated">게시 ${safe(post.date)}${post.url ? ` · ${link(post.url.replace(/^https:\/\/(www\.)?|\/.*$/g, ''))}` : ''}</p>
      <p><strong>[광고]</strong> ${safe(post.notice || `서로 소개하기로 하고 실은 글이에요. 내용은 ${post.name}에서 보내 줬어요.`)}</p>
      ${post.cover ? `<figure class="shot"><img src="${safe(post.cover)}" alt="" width="1200" height="400"></figure>` : ''}
      ${parts.filter(Boolean).join('\n      ')}
      <p class="cta">${link(`${post.name} 가 보기`, ' class="btn"')}</p>`;
}
