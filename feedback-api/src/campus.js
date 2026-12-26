// 대학 학식: 대학 학식은 공용 API가 없어 학교마다 홈페이지 식단 페이지를 읽어 같은 모양으로 바꾼다.
// GET /campus-meal?u=snu&date=2026-10-27
//   → { u, name, date, link, places: [{ name, meals: [{ label: '중식', time, menus: [{ name, price, dishes }] }] }] }
// 학교 페이지는 Cloudflare 캐시에 1시간 두어 같은 페이지를 거듭 받지 않는다(학교 서버 부담 줄이기).
import { DAY, allowed, ipOf, json } from './lib.js';
import { LABELS, cells, each, lines, menusOf, page } from './campus-lib.js';
import cbnu from './campus/cbnu.js';
import cnu from './campus/cnu.js';
import dongguk from './campus/dongguk.js';
import ajou from './campus/ajou.js';
import ewha from './campus/ewha.js';
import hongik from './campus/hongik.js';
import hufs from './campus/hufs.js';
import inha from './campus/inha.js';
import jbnu from './campus/jbnu.js';
import jnu from './campus/jnu.js';
import kookmin from './campus/kookmin.js';
import sejong from './campus/sejong.js';
import ssu from './campus/ssu.js';
import uos from './campus/uos.js';
import cau from './campus/cau.js';
import hanyang from './campus/hanyang.js';
import korea from './campus/korea.js';
import skku from './campus/skku.js';
import yonsei from './campus/yonsei.js';

export { lines, menusOf };

// 서울대: 하루 한 장에 모든 식당이 줄로, 아침·점심·저녁이 칸으로.
// 이름이 *로 시작하는 곳은 날마다 같은 메뉴판(버거·분식 가게)이라 빼고, "<뷔페 특성상 …>" 같은 안내는 지운다
export function parseSnu(html) {
  const body = (html.match(/<table class="menu-table">[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/) || [])[1];
  return cells(body, 'tr').map(row => {
    const name = (lines((row.match(/<td class="title">([\s\S]*?)<\/td>/) || [])[1])[0] || '').replace(/\s*\([\d-]+\)$/, '');
    const meals = ['breakfast', 'lunch', 'dinner'].map((cls, i) => {
      const list = lines((row.match(new RegExp(`<td class="${cls}">([\\s\\S]*?)</td>`)) || [])[1]).join('\n').replace(/<[^<>]*\s[^<>]*>/g, '').split('\n').filter(Boolean);
      const time = (list.find(s => s.startsWith('※ 운영시간')) || '').replace(/^※ 운영시간\s*:\s*/, '');
      const menus = menusOf(list.filter(s => !s.startsWith('※')).map(s => s.replace(/\(#\)/g, '').trim()));
      return { label: LABELS[i], time, menus };
    }).filter(meal => meal.menus.length);
    return { name, meals };
  }).filter(place => place.name && !place.name.startsWith('*') && place.meals.length);
}

// KAIST: 식당마다 한 장, 조식·중식·석식이 칸으로. 식당마다 적는 법이 조금씩 달라서
// 알레르기 번호("(5,6)"·"(1,5,6*)"·"어묵국5,6"·"감자스프2.5.6.")·열량("664Kcal"·"1043cal")·안내 문구(*·★·●·-로 시작, " / "로 이은 줄)를 빼고, "고로케*케찹"의 *는 &로
export function parseKaist(html) {
  const table = (html.match(/<table class="table">([\s\S]*?)<\/table>/) || [])[1] || '';
  const heads = cells(table, 'th').map(th => lines(th)[0] || '');
  const tds = cells(table.split(/<tbody>/i)[1], 'td');
  return heads.map((head, i) => {
    const label = LABELS.find(l => head.startsWith(l));
    const list = lines(tds[i])
      .filter(s => !/^[*★●-]/.test(s) && !s.includes(' / ') && !/kcal|\d\s*cal\b|칼로리/i.test(s))
      .map(s => s.replace(/\s*\((\d+,\s*)*\d+\*?\)/g, '').replace(/\s*\d{1,2}([,.]\s*\d{1,2})*[.,"']*$/, '').replace(/^["']+/, '').replace(/\*/g, '&').trim()).filter(Boolean);
    return label && { label, time: head.slice(label.length).trim(), menus: menusOf(list) };
  }).filter(meal => meal && meal.menus.length);
}

// 부산대: 식당마다 한 주(월~토)가 한 장. 날짜 칸을 찾아 끼니 줄마다 그 칸만 읽는다
export function parsePnu(html, date) {
  const at = html.indexOf('<div class="date">');
  if (at < 0) return [];
  const table = html.slice(html.lastIndexOf('<table', at), html.indexOf('</table>', at));
  const col = [...table.matchAll(/<div class="date">\s*([\d.]+)\s*<\/div>/g)].map(m => m[1].replace(/\./g, '-')).indexOf(date);
  if (col < 0) return [];
  return cells(table.split(/<tbody>/i)[1], 'tr').map(row => {
    const head = lines((row.match(/<th[^>]*>([\s\S]*?)<\/th>/) || [])[1]);
    const label = LABELS.find(l => (head[0] || '').startsWith(l));
    const menus = cells(cells(row, 'td')[col], 'li').map(li => {
      const title = lines((li.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1])[0] || '';
      const priced = title.match(/^(.+?)\s*-\s*([\d,]+원)$/);
      return { name: priced ? priced[1] : title, price: priced ? priced[2] : '', dishes: lines((li.match(/<p>([\s\S]*?)<\/p>/) || [])[1]) };
    }).filter(menu => menu.name || menu.dishes.length);
    return label && { label, time: (head[1] || '').replace(/\s*-\s*/, '~'), menus };
  }).filter(meal => meal && meal.menus.length);
}

const KAIST = 'https://www.kaist.ac.kr/kr/html/campus/053001.html';
const PNU = 'https://www.pusan.ac.kr/kor/CMS/MenuMgr/menuListOnBuilding.do?mCode=MN202';

export const CAMPUSES = {
  // 학교마다 파일 하나(src/campus/*.js): { name, link, load }
  cau, cbnu, cnu, dongguk, ajou, ewha, hanyang, hongik, hufs, inha, jbnu, jnu, kookmin, korea, sejong, skku, ssu, uos, yonsei,
  snu: {
    name: '서울대학교',
    link: date => `https://snuco.snu.ac.kr/foodmenu/?date=${date}`,
    load: async date => parseSnu(await page(`https://snuco.snu.ac.kr/foodmenu/?date=${date}`))
  },
  kaist: {
    name: 'KAIST',
    link: date => `${KAIST}?dvs_cd=fclt&stt_dt=${date}`,
    load: date => each([['fclt', '카이마루(북측 카페테리아)'], ['west', '서맛골(서측식당)'], ['east1', '동맛골(동측 학생식당)'], ['east2', '동맛골(동측 교직원식당)'], ['emp', '교수회관'], ['hawam', '화암 기숙사식당']],
      async ([code, name]) => ({ name, meals: parseKaist(await page(`${KAIST}?dvs_cd=${code}&stt_dt=${date}`)) }))
  },
  pnu: {
    name: '부산대학교',
    link: () => PNU,
    load: date => each([['R001', 'PG002', '금정회관 학생 식당'], ['R004', 'PH002', '학생회관 학생 식당'], ['R001', 'PG001', '금정회관 교직원 식당']],
      async ([building, code, name]) => ({ name, meals: parsePnu(await page(`${PNU}&campus_gb=PUSAN&building_gb=${building}&restaurant_code=${code}&menu_date=${date}`), date) }))
  }
};

// POST로만 주는 학교는 Cloudflare 캐시에 남지 않는다. 읽은 결과를 10분 들고 있어 같은 화면을 거듭 받지 않는다
const recent = new Map(), KEEP = 600_000;

export async function handleCampusMeal(request, env, url) {
  const id = url.searchParams.get('u') || '';
  const date = url.searchParams.get('date') || '';
  const campus = Object.hasOwn(CAMPUSES, id) ? CAMPUSES[id] : null;
  // 날짜는 오늘 앞뒤 40일 안에서만(아무 날짜나 학교 페이지를 받아 오지 않게)
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && Math.abs(Date.parse(`${date}T12:00:00+09:00`) - Date.now()) < 40 * DAY;
  if (!campus || !valid) return json({ error: '학교나 날짜가 올바르지 않아요.' }, 400);
  if (!(await allowed(env.TRACK_RL, `campus:${ipOf(request)}`))) return json({ error: '잠시 후 다시 시도해 주세요.' }, 429);
  const key = `${id}|${date}`;
  let hit = recent.get(key);
  if (!(hit?.at > Date.now() - KEEP)) {
    if (!(await allowed(env.CHAT_RL, `campus:${ipOf(request)}`))) return json({ error: '잠시 후 다시 시도해 주세요.' }, 429);
    try {
      hit = { at: Date.now(), places: await campus.load(date) };
    } catch (error) {
      console.error('campus', id, error?.message);
      return json({ error: '학교 홈페이지에서 학식을 불러오지 못했어요.', link: campus.link(date) }, 502);
    }
    recent.delete(key);
    recent.set(key, hit);
    if (recent.size > 300) recent.delete(recent.keys().next().value);
  }
  return new Response(JSON.stringify({ u: id, name: campus.name, date, link: campus.link(date), places: hit.places }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=600' }
  });
}
