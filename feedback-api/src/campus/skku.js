import { LABELS, cells, each, lines, page } from '../campus-lib.js';

// 성균관대(인문사회과학캠퍼스): 식당마다·끼니마다(조식 B·중식 L·석식 D) 한 주(월~토)가 한 장. 지금 보는 끼니는 눌린 탭(category_btn active)에서,
// 날짜 칸 "수 (12.09)" 안의 코너마다 메뉴 줄("돼지국밥 6500")이나 메뉴 한 줄 + 가격 칸("6000"). 운영시간은 식당 공지의 "평일 중식 - 11:00~14:00"에서
const URL = 'https://www.skku.edu/skku/campus/support/welfare_11.do';
const won = n => `${n.replace(/,/g, '').replace(/\B(?=(\d{3})+$)/g, ',')}원`;
const monday = date => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };

export function parse(html, date) {
  const label = (html.match(/class="category_btn active"[^>]*>\s*(조식|중식|석식)/) || [])[1];
  const day = html.split('<div class="weeListWrap">').slice(1).find(d => d.includes(`(${date.slice(5).replace('-', '.')})`));
  if (!label || !day) return [];
  const menus = day.split('<div class="weeListCont">').slice(1).flatMap(corner => {
    const [first = '', second = ''] = cells(corner, 'li');
    const list = lines((first.match(/<pre>([\s\S]*?)<\/pre>/) || [])[1]).filter(s => !/^[-※]/.test(s));
    const price = (lines(second)[0] || '').match(/^[\d,]+$/) ? won(lines(second)[0]) : '';
    if (list.length && list.every(s => /\s[\d,]{3,}$/.test(s))) return list.map(s => { const [, name, n] = s.match(/^(.+?)\s+([\d,]+)$/); return { name, price: won(n), dishes: [] }; });
    return list.length ? [{ name: list[0], price, dishes: list.slice(1) }] : [];
  });
  const notice = [...html.matchAll(/<pre class="pre">([\s\S]*?)<\/pre>/g)].map(m => lines(m[1]).join('\n')).join('\n');
  const time = (notice.match(new RegExp(`${label}\\s*-?\\s*(\\d{1,2}:\\d{2}\\s*~\\s*\\d{1,2}:\\d{2})`)) || [])[1] || '';
  return menus.length ? [{ label, time: time.replace(/\s/g, ''), menus }] : [];
}

export default {
  name: '성균관대학교',
  link: () => URL,
  // 한 주가 한 장이라 그 주 월요일로 물어 같은 주의 날짜끼리 Cloudflare 캐시를 함께 쓴다
  load: date => each([['10201031', 2, '은행골식당'], ['10201034', 4, '법고을식당'], ['10201033', 6, '금잔디식당']], async ([con, res, name]) => {
    const pages = await Promise.all(['B', 'L', 'D'].map(c => page(`${URL}?mode=info&srShowTime=W&srDt=${monday(date)}&conspaceCd=${con}&srResId=${res}&srCategory=${c}`)));
    return { name, meals: pages.flatMap(html => parse(html, date)).sort((a, b) => LABELS.indexOf(a.label) - LABELS.indexOf(b.label)) };
  })
};
