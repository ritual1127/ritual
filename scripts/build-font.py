"""사이트 글꼴 만들기: Pretendard에서 사이트에 나오는 글자만 남겨 fonts/gradecal-sans.woff2 로 저장한다.

    pip install fonttools brotli
    python scripts/build-font.py <PretendardVariable.ttf>    (npm 패키지 pretendard의 dist/public/variable/ 안에 있다)

글을 늘려도 꼭 다시 돌릴 필요는 없다. 여기 없는 글자만 jsDelivr 조각에서 받는다(styles.css의 --font 순서).
다시 만들면 styles.css에 적힌 글꼴 주소의 ?v=를 올린다.
원본 라이선스(OFL 1.1, fonts/LICENSE.txt)는 고친 글꼴에 'Pretendard'라는 이름을 못 쓰게 하므로 이름을 바꿔 넣는다.
"""
import html
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'fonts' / 'gradecal-sans.woff2'
# 급식 메뉴와 학교 이름에 자주 나오지만 페이지에는 없는 글자(2026년 12월 전국 170개 학교 급식 811끼에서 두 번 이상 나온 글자)
MEAL = '갓걀겉곤곰궈귀귤김깍깻꼬꽁꽃꽈낭냉넛녹놀뇨늉덤덴둑둠둣듀듬랙램랭럭럽렁렐렛롱룽릇릉맑맛맥멘멜멸몬몽묵뭇뱅볶붐붓붕븐빅빔빵뼈뽀뽕뿌쁘삶샌샐샹섬섯셀솥쇼숯슈슘슴십싱싹쌀쌈쑥앗앤얌엽엿옥옹왕욱윌읍잉잌잎잔잼젓젤죽쥐쥬즈즙짬쨈쫀쫄쫑쭈찌찐찜찹첩첼쵸츄칫칵캣컵케콜콤쿨퀘킷탄탈텔톡튀틴팝팥팸팽펄펠풋풍핀핫햄혜훈흑흰'
SKIP = re.compile(r'(admin|android|docs|feedback-api|node_modules|old-domain|promo|scripts|store)[\\/]')

files = [p for p in ROOT.rglob('*.html') if not SKIP.match(str(p.relative_to(ROOT)))]
files += [*ROOT.glob('*.js'), ROOT / 'assistant' / 'kb.json']
chars = set(MEAL) | {chr(c) for c in range(0x20, 0x7F)}
for file in files:
    chars |= set(html.unescape(file.read_text(encoding='utf-8')))

font = instancer.instantiateVariableFont(TTFont(sys.argv[1], recalcTimestamp=False), {'wght': (400, 700)})
for name_id, value in {1: 'Gradecal Sans', 3: 'GradecalSans', 4: 'Gradecal Sans', 6: 'GradecalSans'}.items():
    font['name'].setName(value, name_id, 3, 1, 0x409)
font['fvar'].instances = []  # 굵기 이름표에도 원래 이름이 남아 있다

options = subset.Options(hinting=False, name_IDs=[0, 1, 2, 3, 4, 5, 6, 13, 14])
options.layout_features = [*options.layout_features, 'tnum']  # 점수가 흔들리지 않게 숫자 폭을 맞추는 기능
subsetter = subset.Subsetter(options)
subsetter.populate(unicodes=map(ord, chars))
subsetter.subset(font)
font.flavor = 'woff2'
font.save(OUT)
print(f'{OUT.name}: 글자 {len(font.getBestCmap())}개, {OUT.stat().st_size / 1024:.0f}KB')
