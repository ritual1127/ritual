// 대학 학식 공용 도구: 학교 페이지를 받아 줄·칸으로 나누고 메뉴 묶음으로 바꾼다.
// 학교 하나의 파일(src/campus/*.js)은 이 도구로 { name, link, load }를 만든다.

const UA = 'Mozilla/5.0 (compatible; SeongjeokMeal/1.0; +https://naver1.cloud/todayfood/)';
export const LABELS = ['조식', '중식', '석식'];

export const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
// HTML 조각을 줄 목록으로: <br>과 문단·목록 끝을 줄바꿈으로 보고 태그를 지운다
export const lines = html => decode(String(html || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<br\s*\/?>|<\/(p|li|h\d|div)>/gi, '\n').replace(/<[^>]+>/g, ''))
  .split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
export const cells = (html, tag) => [...String(html || '').matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'))].map(m => m[1]);

// "갈비탕 : 6,000원"·"자율코너(5,500원)"·"일품[6,500원]"·"[일품:6,500원]"·"<셀프코너> 7,000원"·"<+세미뷔페>"·"(한식)"은 메뉴(묶음) 이름,
// 가격만 있는 줄("자율배식" 다음 "(5,500원)")은 바로 앞 줄을 그 가격의 메뉴 이름으로 올린다. 나머지 줄은 앞 메뉴의 반찬이고,
// 이름 붙은 줄보다 앞에 나온 반찬은 이름 없는 메뉴 하나로 묶는다. 이름 앞의 "<A코너>"는 "A코너 · "로
export function menusOf(list) {
  const menus = [];
  for (const line of list) {
    const last = menus[menus.length - 1];
    const alone = line.match(/^\(?([\d,]+)\s*원\)?$/);
    if (alone) {
      if (last && !last.dishes.length && !last.price) last.price = `${alone[1]}원`;
      else if (last && last.dishes.length) {
        menus.push({ name: last.dishes.pop(), price: `${alone[1]}원`, dishes: [] });
        if (!last.name && !last.dishes.length) menus.splice(menus.length - 2, 1);
      }
      continue;
    }
    const head = line.match(/^[<[](.+?)(?:\s*:\s*([\d,]+)\s*원)?[>\]]\s*(?:([\d,]+)\s*원)?$/) || line.match(/^(.+?)\s*(?::|\(|\[)\s*([\d,]+)\s*원[)\]]?$/) || line.match(/^\(([^()]+)\)$/);
    const price = head && (head[2] || head[3]);
    if (head) menus.push({ name: head[1].replace(/^<([^<>]+)>\s*/, '$1 · ').trim(), price: price ? `${price}원` : '', dishes: [] });
    else if (last) last.dishes.push(line);
    else menus.push({ name: '', price: '', dishes: [line] });
  }
  return menus;
}

// 학교 페이지는 Cloudflare 캐시에 1시간 두어 같은 페이지를 거듭 받지 않는다(학교 서버 부담 줄이기).
// POST가 필요한 학교는 init으로 method·body를 넘긴다(POST는 캐시되지 않는다)
// charset은 EUC-KR 같은 옛 인코딩 학교만 넘긴다(기본 UTF-8)
export async function page(url, init = {}, charset = 'utf-8') {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...init.headers }, cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return new TextDecoder(charset).decode(await res.arrayBuffer());
}

// 식당 여러 곳을 한꺼번에 받는다. 실패하거나 빈 식당은 빼고, 모두 실패하면 오류로 본다
export async function each(list, load) {
  const results = await Promise.allSettled(list.map(load));
  if (results.every(r => r.status === 'rejected')) throw results[0].reason;
  return results.filter(r => r.status === 'fulfilled' && r.value.meals.length).map(r => r.value);
}
