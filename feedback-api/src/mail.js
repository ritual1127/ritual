// 광고 심사 결과 메일. Resend의 HTTP API로 보낸다. RESEND_KEY 비밀값이 없으면 보내지 않고, 관리자 화면에서 복사해 직접 보낸다.
import { AD_DAYS, adEnd, safe } from '../../partner/article.js';
import { kstNow } from './lib.js';

const SITE = 'https://gradecal.kr', API = 'https://seongjeok-feedback-api.smilepea.workers.dev';
const OWNER = 'smilepea@naver.com', FROM = '성적 계산기 <ad@gradecal.kr>';

// 보내면 빈 글, 못 보내면 이유. once가 같으면 하루 안에 두 번 눌러도 한 통만 간다.
export async function sendMail(env, { to, subject, html, text }, once) {
  if (!env.RESEND_KEY) return '메일 열쇠가 아직 없어서 보내지 못했어요. 복사해서 직접 보내 주세요.';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Bearer ${env.RESEND_KEY}`, 'Content-Type': 'application/json', 'User-Agent': 'gradecal-ad-mail', 'Idempotency-Key': once },
    body: JSON.stringify({ from: FROM, to: [to], reply_to: OWNER, subject, html, text })
  }).catch(() => null);
  if (res?.ok) return '';
  const { message } = await res?.json().catch(() => null) ?? {};
  console.error('mail', res?.status, message);
  return `메일을 보내지 못했어요. ${message || '잠시 뒤에 다시 눌러 주세요.'}`;
}

const day = ms => kstNow(ms).label.replace(/ \(.*/, '');
const clock = ms => new Date(ms + 9 * 3600e3).toISOString().slice(11, 16);

// 실렸을 때(live)와 고칠 점이 있을 때(fix) 보내는 메일
export function resultMail(row) {
  const { name } = JSON.parse(row.post), host = row.url.replace(/^https:\/\/(?:www\.)?|[/?#].*$/g, '');
  return row.status === 'live' ? build(row.email, {
    subject: `[성적 계산기] ${name} 광고가 실렸어요`, mark: '✓', color: '#34C759', title: '광고가 실렸어요',
    lead: `${name} 광고가 심사를 통과했어요. 지금부터 ${AD_DAYS}일 동안 계산기 아래와 광고 탭에서 볼 수 있어요.`,
    image: `${API}/partner/${row.id}/pc`, facts: [['서비스', name], ['주소', host], ['게시한 날', day(row.done)], ['게시 기간', `${AD_DAYS}일, ${day(adEnd(row.done))}까지`]],
    button: ['실린 글 보기', `${SITE}/partner/?ad=${row.id}`],
    foot: "바꾸거나 내리고 싶으면 신청했던 브라우저에서 '광고 올리기'를 열어 주세요. 이 메일에 답장해도 돼요."
  }) : build(row.email, {
    subject: `[성적 계산기] ${name} 광고에 고칠 점이 있어요`, mark: '!', color: '#FF9500', title: '조금만 고쳐 주세요',
    lead: `${name} 광고를 살펴봤어요. 아래 내용을 고쳐서 다시 보내 주시면 바로 볼게요.`, note: row.note,
    button: ['고치러 가기', `${SITE}/partner/new/`],
    foot: '신청했던 브라우저에서 열면 적어 둔 글과 사진이 그대로 있어요. 궁금한 점은 이 메일에 답장해 주세요.'
  });
}

// 운영자에게 알리는 메일: 새 신청(하루 안에 봐야 할 시각을 제목에 적는다), 매일 다시 보다가 내린 광고
export function ownerMail(row) {
  const { name, text } = JSON.parse(row.post), report = JSON.parse(row.ai), items = Object.values(report || {}).filter(item => item.r !== 'ok');
  const desk = { facts: [['주소', row.url]], button: ['관리자 화면 열기', `${SITE}/admin/`] };
  if (row.status === 'off') return build(OWNER, {
    ...desk, subject: `[광고] ${name} 광고를 내렸어요`, mark: '!', color: '#FF9500', title: `${name} 광고를 내렸어요`, note: row.note,
    lead: '매일 하는 확인에서 실을 수 없는 내용이 보여서 바로 내렸어요. 사이트를 열어 보고, 괜찮으면 관리자 화면에서 다시 실어 주세요.', foot: '광고를 자동으로 내릴 때마다 한 통씩 와요.'
  });
  return build(OWNER, {
    ...desk, subject: `[광고 신청] ${name}, 내일 ${clock(row.at)}까지 봐 주세요`, mark: '광고', color: '#0066CC', title: `${name} 광고가 들어왔어요`,
    lead: `${text}. ${!report ? 'AI가 답하지 못해서 처음부터 봐 주셔야 해요.' : items.some(item => item.r === 'no') ? 'AI는 고칠 점이 있다고 했는데, 사람이 다시 봐 달라고 했어요.' : items.length ? 'AI가 직접 봐 달라고 남긴 것이 있어요.' : 'AI 심사는 모두 통과했어요.'}`,
    note: items.map(item => item.why).join('\n'), foot: '광고 신청이 들어올 때마다 한 통씩 와요.'
  });
}

const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Pretendard','Malgun Gothic',sans-serif";
// 메일 앱은 style 태그와 flex를 지우는 곳이 많아서 표와 인라인 스타일로만 그린다. 들어오는 글은 모두 글자로만 넣는다
function build(to, { subject, mark, color, title, lead, image, note, facts = [], button, foot }) {
  const cell = (html, style = '') => `<tr><td style="padding:0 32px;${style}">${html}</td></tr>`;
  const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${safe(subject)}</title></head>
<body style="margin:0;padding:0;background:#F5F5F7;${FONT};word-break:keep-all">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${safe(lead)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F7"><tr><td align="center" style="padding:36px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 16px"><a href="${SITE}/" style="text-decoration:none;color:#1D1D1F;font-size:15px;font-weight:600"><img src="${SITE}/icon-192.png" width="28" height="28" alt="" style="vertical-align:middle;border:0;border-radius:7px;margin-right:8px">성적 계산기</a></td></tr>
<tr><td style="background:#FFFFFF;border:1px solid #E0E0E0;border-radius:20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${cell(`<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" style="min-width:20px;height:44px;padding:0 12px;border-radius:22px;background:${color};color:#FFFFFF;font-size:${mark.length > 1 ? 15 : 22}px;line-height:44px;font-weight:700">${safe(mark)}</td></tr></table>`, 'padding-top:32px')}
${cell(`<h1 style="margin:18px 0 0;font-size:26px;line-height:1.3;letter-spacing:-.02em;color:#1D1D1F">${safe(title)}</h1><p style="margin:10px 0 0;font-size:16px;line-height:1.65;color:#333336">${safe(lead)}</p>`)}
${image ? cell(`<img src="${safe(image)}" width="494" alt="실린 광고 사진" style="display:block;width:100%;height:auto;margin-top:22px;border:0;border-radius:14px">`) : ''}
${note ? cell(`<div style="margin-top:22px;padding:16px 18px;border-radius:14px;background:#F5F5F7;font-size:16px;line-height:1.65;color:#1D1D1F">${safe(note).replace(/\n/g, '<br>')}</div>`) : ''}
${facts.length ? cell(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px">${facts.map(([key, value]) => `<tr><td style="padding:11px 0;border-top:1px solid #E8E8ED;font-size:14px;color:#6E6E73;white-space:nowrap">${safe(key)}</td><td align="right" style="padding:11px 0 11px 16px;border-top:1px solid #E8E8ED;font-size:14px;color:#1D1D1F;word-break:break-all">${safe(value)}</td></tr>`).join('')}</table>`) : ''}
${cell(`<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px"><tr><td style="border-radius:999px;background:#0066CC"><a href="${safe(button[1])}" style="display:inline-block;padding:13px 26px;font-size:16px;color:#FFFFFF;text-decoration:none">${safe(button[0])}</a></td></tr></table>`)}
${cell(`<p style="margin:26px 0 0;padding-top:18px;border-top:1px solid #E8E8ED;font-size:14px;line-height:1.6;color:#6E6E73">${safe(foot)}</p>`, 'padding-bottom:30px')}
</table></td></tr>
<tr><td style="padding:18px 4px 0;font-size:13px;line-height:1.6;color:#6E6E73">성적 계산기 · <a href="${SITE}/" style="color:#6E6E73">gradecal.kr</a><br>광고 신청 결과를 알리려고 보낸 메일이에요.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [title, lead, note, facts.map(([key, value]) => `${key}: ${value}`).join('\n'), `${button[0]}: ${button[1]}`, foot, '성적 계산기 gradecal.kr'].filter(Boolean).join('\n\n');
  return { to, subject, html, text };
}
