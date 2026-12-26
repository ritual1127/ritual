// 옛 주소 naver1.cloud → gradecal.kr. 구글 서치 콘솔 '주소 변경'은 서버 301만 인정한다.
// #from-naver1을 받은 새 사이트(site-nav.js)는 저장값을 가지러 /move/에 한 번 들른다. 저장값은 주소마다 따로라 이 주소에서만 읽힌다.
const NEW = 'https://gradecal.kr';
// site-nav.js의 MOVED_KEYS와 같아야 한다
const KEYS = ['scoreCalc', 'targetCalc', 'gpaRows', 'gpaScale', 'rankRows', 'rankSystem', 'suneungCalc',
  'neisSchool', 'neisClass', 'neisTimetableMode', 'campus', 'mealMode', 'theme'];

const MOVE = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>성적 계산기</title>
<script>
(function () {
  var keys = ${JSON.stringify(KEYS)}, data = {}, any = false;
  try { keys.forEach(function (k) { var v = localStorage.getItem(k); if (v !== null) { data[k] = v; any = true; } }); } catch (e) {}
  // 돌아갈 곳은 gradecal.kr 안의 경로만 받는다. #이 있으면 남이 만든 #move= 값이 우리가 옮긴 값처럼 들어가므로 받지 않는다
  var to = new URLSearchParams(location.search).get('to') || '/';
  if (!/^\\/(?!\\/)[^\\\\#]*$/.test(to)) to = '/';
  location.replace('${NEW}' + to + (any ? '#move=' + encodeURIComponent(JSON.stringify(data)) : ''));
})();
</script></head>
<body><p><a href="${NEW}/">gradecal.kr로 가기</a></p></body></html>`;

export default {
  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/move/') {
      return new Response(MOVE, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'origin' } });
    }
    return Response.redirect(`${NEW}${url.pathname}${url.search}#from-naver1`, 301);
  }
};
