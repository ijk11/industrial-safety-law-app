# -*- coding: utf-8 -*-
"""data/ 의 법령 JSON을 단일 HTML 앱으로 묶는다 (실행 중 네트워크 호출 없음).

    python scripts/build_app.py

원문 전체를 gzip+base64로 파일 안에 넣고, 앱이 열릴 때 기기 안에서 펼친다.
산출물: dist/산안법-조문찾기.html
"""
import base64, collections, copy, gzip, hashlib, io, json, os, re, sys, unicodedata
import html as html_mod

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def icon_data():
    with open(os.path.join(ROOT, "web", "icons", "icon-180.png"), "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode("ascii")


def icon_version():
    digest = hashlib.sha256()
    directory = os.path.join(ROOT, "web", "icons")
    for name in sorted(os.listdir(directory)):
        if name.endswith(".png"):
            digest.update(name.encode())
            with open(os.path.join(directory, name), "rb") as f:
                digest.update(f.read())
    return digest.hexdigest()[:12]

# 법령 위계 → 배지 약호 · 색 단계 · 필터 묶음 · 계열
# 계열은 본문의 "법 제4조" 처럼 짧게 부른 인용을 어느 법으로 풀지 가른다.
# 중대재해처벌법 시행령의 "법" 은 산안법이 아니라 중대재해처벌법이다.
LEVELS = [
    ("산업안전보건법", "법", 1, "법률", "산안"),
    ("산업안전보건법 시행령", "령", 2, "시행령", "산안"),
    ("산업안전보건법 시행규칙", "칙", 3, "시행규칙", "산안"),
    ("산업안전보건기준에 관한 규칙", "기준", 4, "기준규칙", "산안"),
    ("유해ㆍ위험작업의 취업 제한에 관한 규칙", "취업제한", 4, "취업제한규칙", "산안"),
    ("중대재해 처벌 등에 관한 법률", "중대재해", 1, "중대재해", "중대재해"),
    ("중대재해 처벌 등에 관한 법률 시행령", "중대재해령", 2, "중대재해", "중대재해"),
]

# 고시는 fetch_laws.py 의 나열 순서(주제별)를 그대로 따른다
sys.path.insert(0, os.path.join(ROOT, "scripts"))
from fetch_laws import NOTICES, norm  # noqa: E402

# 감독규정과 표준안전작업지침·기술지침은 배지와 묶음을 따로 준다.
# 지침은 단계 6으로 두어 같은 조건의 검색 결과에서 고시보다 뒤에 나온다.
NOTICE_LEVELS = {
    norm("근로감독관 집무규정(산업안전보건)"): ("감독규정", 5, "감독규정"),
    norm("가설공사 표준안전 작업지침"): ("지침", 6, "지침"),
    norm("굴착공사 표준안전 작업지침"): ("지침", 6, "지침"),
    norm("발파 표준안전 작업지침"): ("지침", 6, "지침"),
    norm("철골공사표준안전작업지침"): ("지침", 6, "지침"),
    norm("추락재해방지표준안전작업지침"): ("지침", 6, "지침"),
    norm("콘크리트공사 표준안전 작업지침"): ("지침", 6, "지침"),
    norm("터널공사 표준안전 작업지침-NATM공법"): ("지침", 6, "지침"),
    norm("해체공사표준안전작업지침"): ("지침", 6, "지침"),
    norm("벌목 표준안전 작업지침"): ("지침", 6, "지침"),
    norm("운반하역 표준안전 작업지침"): ("지침", 6, "지침"),
    norm("가스누출감지경보기 설치에 관한 기술상의 지침"): ("지침", 6, "지침"),
    norm("감전재해 예방을 위한 기술상의 지침"): ("지침", 6, "지침"),
    norm("공작기계 안전기준 일반에 관한 기술상의 지침"): ("지침", 6, "지침"),
    norm("저압산업용기계기구의 부속전기설비의 전기재해 예방을 위한 기술상의 지침"): ("지침", 6, "지침"),
    norm("정전기재해 예방을 위한 기술상의 지침"): ("지침", 6, "지침"),
    norm("제1차 금속산업 안전작업지침"): ("지침", 6, "지침"),
    norm("철강업에 있어서 수증기 폭발 및 고열물 접촉위험 방지를 위한 기술상의 지침"): ("지침", 6, "지침"),
}


def load(path):
    with io.open(path, encoding="utf-8") as f:
        return json.load(f)


def collect():
    docs = []
    laws_dir = os.path.join(ROOT, "data", "laws")
    files = {norm(os.path.splitext(f)[0]): os.path.join(laws_dir, f) for f in os.listdir(laws_dir)}
    for name, short, level, group, family in LEVELS:
        f = files.get(norm(name))
        if not f:
            print("  [건너뜀] 없음:", name)
            continue
        d = load(f)
        d["약호"], d["단계"], d["군"], d["계"] = short, level, group, family
        docs.append(d)

    nt_dir = os.path.join(ROOT, "data", "notices")
    nfiles = {norm(os.path.splitext(f)[0]): os.path.join(nt_dir, f) for f in os.listdir(nt_dir)}
    for name in NOTICES:
        f = nfiles.get(norm(name))
        if not f:
            print("  [건너뜀] 없음:", name)
            continue
        d = load(f)
        d["약호"], d["단계"], d["군"] = NOTICE_LEVELS.get(norm(name), ("고시", 5, "고시"))
        d["계"] = "산안"
        docs.append(d)
    return docs


# ---------------- 별표 괘선 ----------------
# 별표 551건 중 91건은 표가 아니라 글을 상자에 넣어 둔 것이거나 아예 괘선이 없다.
# 그런 것은 괘선 장식만 걷어내 비례 글꼴로 흘려 보낸다 (폰에서 가로로 잘리지 않는다).
# 진짜 표 460건은 칸이 맞아야 하므로 손대지 않는다.
V = "│┃"
H = "─━"
JOINT = "┌┬┐├┼┤└┴┘┏┳┓┣╋┫┗┻┛┠┨┯┷┰┸╂┿┝┥╈┍┖┑┒┚┢┪╁┎╀┕┾┶╊"
BOX = V + H + JOINT
BOXSET = set(BOX)
RE_BOX = re.compile("[" + re.escape(BOX) + "]")


def is_border(l):
    """괘선만으로 이뤄진 줄. 모서리 없이 ─ 로 시작하는 줄도 포함한다."""
    s = l.strip()
    return bool(s) and set(s) <= BOXSET | {" "} and any(c in H for c in s)


def col_count(text):
    n = 0
    for l in text.split("\n"):
        if is_border(l):
            n = max(n, sum(1 for c in l if c in JOINT) - 1)
        s = l.strip()
        if s and s[0] in V:
            n = max(n, sum(1 for c in s if c in V) - 1)
    return n


def space_aligned(text):
    """괘선 없이 공백으로 칸을 맞춘 것. 비례 글꼴로 흘리면 정렬이 깨진다."""
    ls = [l for l in text.split("\n") if l.strip()]
    if len(ls) < 4:
        return False
    return sum(1 for l in ls if re.search(r"\S {2,}\S", l)) / len(ls) >= 0.3


def strip_box(text):
    out = []
    for l in text.split("\n"):
        if is_border(l):
            continue
        s = l.rstrip()
        while s and s[0] in V:
            s = s[1:]
        while s and s[-1] in V:
            s = s[:-1]
        out.append(s.rstrip())
    return out


def convert(text):
    """('글'|'표', 내용). '글' 은 비례 글꼴로 흘려도 되는 것.

    줄바꿈은 손대지 않는다. 원문이 칸 너비에 맞춰 접어 둔 자리에 공백이 있었는지가
    데이터에 남아 있지 않아(줄 끝 공백이 전부 잘려 있다), 도로 이으면 '해당 지정기관'
    이 '해당지정기관' 이 된다. 법령 원문을 바꾸는 셈이라 하지 않는다.
    """
    if col_count(text) > 1:
        return "표", text
    if not RE_BOX.search(text):
        return ("표", text) if space_aligned(text) else ("글", text)
    body = "\n".join(strip_box(text)).strip("\n")
    # 안전망 — 벗겼는데도 괘선이 남았다면 표를 잘못 본 것이다. 원문 그대로 둔다.
    if RE_BOX.search(body):
        return "표", text
    return "글", body



# 괘선표를 진짜 표로 — 466건 중 171건이 글자 손실 없이 풀린다.
# 중첩 표·끊긴 테두리처럼 조금이라도 미심쩍으면 None 을 돌려주고 원문 그대로 둔다.
NL = chr(10)

def dw(ch):
    return 2 if unicodedata.east_asian_width(ch) in "WFA" else 1


def at(line, chars):
    out, x = [], 0
    for ch in line:
        if ch in chars:
            out.append(x)
        x += dw(ch)
    return out


EDGE = V + JOINT


def is_row(l):
    """행으로 볼 줄. 병합된 칸을 가르느라 ├ 로 시작하는 줄도 행의 일부다."""
    s = l.strip()
    return bool(s) and s[0] in EDGE


def blocks(text):
    out, cur, kind = [], [], None
    # API에는 제목 바로 뒤나 '나. 인력별 기준' 앞에 테두리가 붙기도 한다.
    # 글과 테두리를 분리해야 괘선이 본문으로 접히거나 표의 첫 행이 어긋나지 않는다.
    lines = []
    for line in text.split(NL):
        start = 0
        for m in re.finditer(r"[\u2500-\u257f][\u2500-\u257f \t]*[\u2500-\u257f]", line):
            if not is_border(m[0]):
                continue
            # 앞에 세로선이 이미 지나갔다면 제목 뒤에 붙은 테두리가 아니라, 병합된
            # 칸을 가운데서 가르는 줄이다. 잘라 내면 앞은 반쪽 행이 되고 괘선 조각은
            # 가로 위치를 잃는다 — 통째로 한 행으로 둔다.
            if any(c in V for c in line[:m.start()]):
                break
            prefix = line[start:m.start()]
            if prefix.strip():
                lines.append(prefix)
            lines.append((prefix if not prefix.strip() else "") + m[0])
            start = m.end()
        if start == 0 or line[start:].strip():
            lines.append(line[start:])
    for l in lines:
        k = "tbl" if (is_border(l) or is_row(l)) else "txt"
        if k != kind:
            if cur:
                out.append((kind, cur))
            cur, kind = [], k
        cur.append(l)
    if cur:
        out.append((kind, cur))
    return out


TOPLEFT = "┌┏┍┎"


def tables(lines):
    """붙어 있는 표들을 하나씩 떼어 낸다.

    빈 줄 없이 표가 잇달아 오면 한 덩이로 잡히는데, 폭이 서로 다르면 열 경계가
    뒤섞여 어느 쪽도 풀지 못한다. 왼쪽 위 모서리가 나오면 새 표가 시작된 것이다."""
    out, cur = [], []
    for l in lines:
        s = l.strip()
        if cur and s[:1] in TOPLEFT and is_border(l):
            out.append(cur)
            cur = []
        cur.append(l)
    if cur:
        out.append(cur)
    return out


def split_cells(l, edges, tol, counts=None):
    """한 줄을 세로선 기준으로 자른다 → [(글, 시작칸, 끝칸)].

    원문이 칸을 넘겨 세로선이 밀린 표가 많다. 가까운 경계로 붙여 읽되,
    순서가 뒤집히거나 tol 보다 멀면 손을 뗀다.

    병합된 칸을 가르는 ├──┤ 는 그 자리가 곧 칸 경계이고 사이의 ─ 는 빈 칸이다."""
    pos = at(l, EDGE)
    if len(pos) < 2:
        return None
    if len(pos) == len(edges):
        # 세로선 수가 열 경계 수와 같으면 차례가 곧 답이다. 글이 칸을 넘쳐 선이
        # 한참 밀린 줄도 이 길로 제대로 읽힌다 — 자리를 재지 않고 차례로 맞춘다.
        snap = list(range(len(edges)))
    else:
        snap, prev = [], -1
        for p in pos:
            # 같은 거리에 경계가 둘이면 여러 줄이 쓴 쪽을 택한다. 원문에서 한 칸
            # 밀린 줄이 만든 가짜 경계보다, 테두리마다 나오는 진짜 경계가 옳다.
            k = min(range(len(edges)),
                    key=lambda j: (abs(edges[j] - p), -(counts or {}).get(edges[j], 0)))
            if abs(edges[k] - p) > tol or k <= prev:
                return None
            snap.append(k)
            prev = k
    cells, buf, start, seen = [], None, None, 0
    for ch in l:
        if ch in EDGE:
            k = snap[seen]
            seen += 1
            if buf is not None:
                cells.append(("".join(buf), start, k))
            buf, start = [], k
            continue
        if buf is not None and ch not in H:   # 칸을 가르는 ─ 는 글이 아니다
            buf.append(ch)
    # 오른쪽 테두리가 빠진 줄이 흔하다 — 글이 칸을 넘치면 원문이 선을 못 긋는다.
    # 그때 마지막 칸은 표의 오른쪽 끝까지로 본다. 왼쪽 자리는 세로선이 말해 주므로
    # 지어내는 것이 아니고, 버리면 글자가 통째로 사라진다.
    if not cells:
        return None
    rest = "".join(buf) if buf is not None else ""
    if rest.strip():
        if start is None or start >= len(edges) - 1:
            return None
        cells.append((rest, start, len(edges) - 1))
    elif cells[-1][2] < len(edges) - 1:
        # 오른쪽에서 짧게 끝난 줄이다. 마지막 칸을 표의 오른쪽 끝까지 늘린다.
        t, a, _ = cells[-1]
        cells[-1] = (t, a, len(edges) - 1)
    return cells


SHIFT = 2   # 원문에서 칸이 밀리는 폭. 이보다 가까우면 같은 경계로 본다


def merge_edges(counts):
    """가까운 경계를 한 자리로 묶는다.

    같은 표인데 줄마다 세로선이 한두 칸씩 밀려 있는 원문이 많다. 그대로 두면
    한 경계가 둘로 잡혀 어느 칸에도 맞지 않게 되고, 표 전체를 놓친다.
    묶은 자리는 가장 여러 줄이 쓴 위치로 정한다 — 다수가 옳다."""
    groups = []
    for p in sorted(counts):
        if groups and p - groups[-1][-1] <= SHIFT:
            groups[-1].append(p)
        else:
            groups.append([p])
    return [max(g, key=lambda x: (counts[x], -x)) for g in groups]


def parse(lines):
    """[[(글, colspan), ...], ...] 로. 못 풀면 None.

    먼저 원문의 경계를 그대로 두고 푼다. 그래야 폭이 두 칸뿐인 좁은 열을 잃지 않는다.
    못 풀었을 때만 가까운 경계를 묶어 다시 본다 — 밀린 줄 때문에 놓치는 표가 많다."""
    borders = [l for l in lines if is_border(l)]
    if not borders:
        return None
    counts = collections.Counter(p for l in borders for p in at(l, JOINT))
    got = _parse(lines, sorted(counts), counts)
    if got is not None:
        return got
    merged = merge_edges(counts)
    return _parse(lines, merged, counts) if len(merged) != len(counts) else None


def _parse(lines, edges, counts=None):
    if len(edges) < 3:
        return None
    gap = min(b - a for a, b in zip(edges, edges[1:]))
    tol = max(1, min(8, gap // 2))

    groups, cur = [], []
    for l in lines:
        if is_border(l):
            if cur:
                groups.append(cur)
            cur = []
            continue
        if is_row(l):
            cur.append(l)
        elif l.strip():
            return None
    if cur:
        groups.append(cur)
    if not groups:
        return None
    # 안쪽 칸막이가 없는 표는 어디서 행이 갈리는지 원문이 말해 주지 않는다. 통째로
    # 한 행으로 묶으면 위험물질과 기준량이 짝을 잃고, 줄마다 자르면 한 위반행위가
    # 다섯 줄로 흩어진다. 오른쪽 끝 칸이 채워진 줄에서 새 행이 시작된다고 본다 —
    # 이어지는 줄은 왼쪽 글만 넘어오고 값 칸은 비어 있다.
    loose = sum(1 for l in lines[1:-1] if is_border(l)) <= 1

    rows = []
    for gi, g in enumerate(groups):
        shape, acc = None, None
        for l in g:
            cs = split_cells(l, edges, tol, counts)
            if cs is None or cs[0][1] != 0 or cs[-1][2] != len(edges) - 1:
                return None
            sig = [(a, b) for _, a, b in cs]
            if shape is None:
                shape, acc = sig, [[t] for t, _, _ in cs]
            elif sig != shape or (loose and gi and cs[-1][0].strip()):
                rows.append(_row(acc, shape))     # 칸 모양이 바뀌거나 값이 새로 나오면 새 행
                shape, acc = sig, [[t] for t, _, _ in cs]
            else:
                for i, (t, _, _) in enumerate(cs):
                    acc[i].append(t)
        if acc:
            rows.append(_row(acc, shape))
    if not rows:
        return None
    if loose:
        carry_leading(rows)
    # 셀 안에 괘선이 남았다면 표 안에 표가 또 그려진 것이다. 손대지 않는다.
    for row in rows:
        for text, _ in row:
            if any(c in BOXSET for c in text):
                return None
    return rows


# 표 안의 목 기호. MARK 는 본문용이라 "1)" 이나 "가)" 를 잡지 못한다.
ITEM = re.compile(r"^\s*(?:[가-힣]\s*[.)]|[0-9]+\s*[.)]|\([0-9]+\)|[①-⑮㉠-㉯]|[○◦●▪□■※])")


NUM = re.compile(r"[\d,.·~\s%-]+")   # 금액·수치 칸. 앞 행으로 끌어올리지 않는다


def carry_leading(rows):
    """행이 갈린 뒤에도 왼쪽 이름 칸은 앞 행에서 이어진다.

    값이 새로 나오면 새 행으로 가르는데, 그때 이름 칸의 접힌 뒷부분까지 새 행으로
    끌려가 문장이 끊긴다 — 「노사협의체를 구」에서 잘리고 「성ㆍ운영하지 않은 경우를
    포함한다)」가 다음 행에 남는다. 목 기호로 시작하지 않으면 앞 칸에 이어 붙인다."""
    for i in range(1, len(rows)):
        for j in range(min(len(rows[i]), len(rows[i - 1]))):
            text, span = rows[i][j]
            if not text.strip():
                continue                      # 빈 칸은 지나친다
            if ITEM.match(text.lstrip()) or NUM.fullmatch(text):
                break                         # 새 항목이거나 값이다. 여기부터는 이 행의 것
            prev, pspan = rows[i - 1][j]
            if not prev.strip() or pspan != span:
                break
            rows[i - 1][j] = (prev + NL + text, pspan)
            rows[i][j] = ("", span)


def _row(acc, shape):
    return [(NL.join(x.rstrip() for x in acc[i]).strip(), shape[i][1] - shape[i][0])
            for i in range(len(acc))]



# ---------------- 접힌 줄 되돌리기 ----------------
# 접힌 자리에 공백이 있었는지는 데이터에 없다. 찍어서 이으면 띄어쓰기가 대량으로 틀리므로
# (표본 대조 결과 근거 없는 추정의 정답률은 61%뿐이었다) 근거가 있는 자리만 잇는다.

# 새 항목이 시작하는 줄. '다)' 처럼 '…제외한다)' 의 꼬리와 헷갈리는 모양은 넣지 않는다.
MARK = re.compile(r"^\s*(?:[○◦●▪□■※]|[0-9]+\s*\.|[가-힣]\s*\.\s|\([0-9]+\)|[-–—]\s|비고)")
# 홀로 쓰이는 낱말 — 앞뒤로 반드시 띄어 쓴다.
NEXT_WORD = re.compile(r"^(?:및|또는|각|기타|해당|다만)(?![가-힣])|^(?:등|중)(?:[의은는을를과와에도만,.)]|으로|$)")
PREV_WORD = re.compile(r"(?:^|\s)(?:및|또는|등|중|각|기타|해당)$")
# 붙여 쓰는 것이 문법으로 정해진 자리
NO_SPACE_BEFORE = ")]}」』〉》,.·ㆍ;:%"
NO_SPACE_AFTER = "([{「『〈《"
TAIL = re.compile(r"[0-9A-Za-z가-힣]+$")
HEAD = re.compile(r"^[0-9A-Za-z가-힣]+")
# 법령 인용은 한 낱말이다 — 제29 + 조, 제 + 29 처럼 끊긴 자리는 붙인다
CITE_L = re.compile(r"(?:제\s*)?\d+$")
CITE_R = re.compile(r"^(?:조|항|호|목|절|장|편|관|류|종)(?![가-힣])|^의\s*\d")


class Corpus:
    """원문에서 한 줄에 붙어 쓰인 문맥을 줄 복원의 근거로 삼는다."""

    def __init__(self, text):
        self.text = text
        self.words = set(re.findall(r"[가-힣]+", text))

    def decide(self, left, right):
        """끊긴 자리의 앞뒤 낱말을 떼어 내 조문에서 찾는다.
        문장부호가 섞이면 못 찾으므로 글자만 남긴다."""
        m = TAIL.search(left)
        n2 = HEAD.match(right)
        if not m or not n2:
            return None
        a, b = m.group()[-6:], n2.group()[:6]
        # '면\n적', '근로\n자'처럼 짧아서 아래의 문맥 검사에서 빠지던 낱말.
        # 조문에 완전한 낱말로 있고 띄어 쓴 반례가 없을 때에만 붙인다.
        if len(m.group() + n2.group()) <= 3 and a + b in self.words and a + " " + b not in self.text:
            return ""
        for i in range(len(a), 0, -1):
            for j in range(len(b), 0, -1):
                if i + j < 4:
                    continue
                x, y = a[-i:], b[:j]
                stuck = x + y in self.text
                spaced = x + " " + y in self.text
                if stuck != spaced:
                    return "" if stuck else " "
        # 마지막으로 한 글자씩 맞대어 본다. 표 안은 칸이 좁아 낱말 한가운데서 접히는
        # 일이 잦은데, 위 검사는 넉 자를 요구해 '구/성하지' 같은 자리를 늘 놓친다.
        # 조문에 그 두 글자가 낱말로 있고 띄어 쓴 반례가 없을 때에만 붙인다.
        # 한쪽이 한 글자짜리 토막일 때만 — 낱말이 한가운데서 끊긴 자리다.
        # 양쪽이 다 온전한 낱말이면 원래 띄어 쓴 것일 수 있어 손대지 않는다
        # (「증상」+「판단」을 붙여 「증상판단」으로 만들면 안 된다).
        if len(m.group()) > 1 and len(n2.group()) > 1:
            return None
        x, y = a[-1:], b[:1]
        if x and y and x + y in self.words and x + " " + y not in self.text:
            return ""
        return None


def gap_for(left, right, corpus):
    """이 자리에 무엇이 있었는지. 모르면 None (줄바꿈을 그대로 둔다)."""
    if not left or not right:
        return None
    if right[0] in NO_SPACE_BEFORE:
        return ""
    if left[-1] in NO_SPACE_AFTER:
        return ""
    if left[-1] in ",;:":
        return " "
    if CITE_L.search(left) and CITE_R.match(right):
        return ""
    if left.endswith("제") and right[:1].isdigit():
        return ""
    # 괄호가 열리는 자리는 줄을 바꾸는 편이 읽기 좋다 (그대로 둔다)
    if right[0] in NO_SPACE_AFTER:
        return None
    g = corpus.decide(left, right) if corpus else None
    if g is not None:
        return g
    if NEXT_WORD.match(right) or PREV_WORD.search(left):
        return " "
    return None


def join(frags, corpus=None):
    frags = [f.rstrip() for f in frags]
    if len([f for f in frags if f.strip()]) < 2:
        return NL.join(f.strip() for f in frags).strip()
    out = ""
    for f in frags:
        s = f.strip()
        if not s:
            continue
        if not out:
            out = s
            continue
        last = out.split(NL)[-1]
        # 인쇄용 줄 끝의 '한/된/있/없'과 다음 줄의 '다.'는 문장 하나다.
        # 목 기호를 먼저 검사하면 '한다.'가 영원히 두 줄로 남는다.
        ending = last.endswith(("한", "된", "있", "없")) and re.match(r"^다[.)\]〉》」』,]", s)
        if MARK.match(f) and not ending:
            out += NL + s
            continue
        g = "" if ending else gap_for(last, s, corpus)
        out += (g + s) if g is not None else (NL + s)
    return out.strip()


def build_corpus(docs):
    """조문과 글 형식 별표의 끊기지 않은 문맥을 모은다. 표의 다른 칸은 섞지 않는다."""
    buf = []
    for d in docs:
        for a in d.get("조문", []):
            if a.get("본문"):
                buf.append(a["본문"])
            for h in a.get("항", []) or []:
                if h.get("내용"):
                    buf.append(h["내용"])
                buf.extend(h.get("호", []) or [])
        for b in d.get("별표", []):
            kind, text = convert(b.get("내용", ""))
            if kind == "글":
                buf.append(text)
    return Corpus(NL.join(buf))


def split_table(text, corpus=None):
    """별표를 [['t', 글] | ['r', 행목록] | ['p', 원문]] 으로 자른다. 표가 하나도 없으면 None.

    덩이 하나를 못 풀었다고 별표 전체를 원문으로 떨어뜨리지 않는다. 그렇게 하면
    멀쩡히 풀린 표까지 고정폭으로 남아 폰에서 가로로 잘린다 — 별표 5 는 표 열한
    덩이가 한 칸짜리 상자 하나 때문에 통째로 원문이었다.
    못 푼 덩이는 'p' 로 원문 그대로 둔다. 글자는 하나도 잃지 않는다.
    """
    out, seen = [], False
    for kind, lines in blocks(text):
        if kind == "txt":
            s = join(lines, corpus)
            # 세로선이 남은 조각은 표의 일부다. 흘려보내면 칸이 뒤섞이므로 원문으로 둔다.
            if RE_BOX.search(s):
                out.append(["p", NL.join(lines)])
                continue
            if s.strip():
                out.append(["t", s])
            continue
        # 칸이 하나뿐인 상자는 표가 아니라 글을 담아 둔 것이다. 괘선만 걷어내 흘린다.
        if col_count(NL.join(lines)) <= 1:
            body = NL.join(strip_box(NL.join(lines))).strip(NL)
            if not RE_BOX.search(body):
                s = join(body.split(NL), corpus)
                if s.strip():
                    out.append(["t", s])
                continue
        for sub_lines in tables(lines):
            rows = parse(sub_lines)
            if rows is None:
                out.append(["p", NL.join(sub_lines)])
                continue
            seen = True
            rows = [[(join(c.split(NL), corpus), n) for c, n in row] for row in rows]
            out.append(["r", [[c if n == 1 else [c, n] for c, n in row] for row in rows]])
    return out if seen else None


def attach_penalty(docs, corpus):
    """제12장 벌칙·과태료를 산안법 조문에 붙인다. 조문을 읽다가 바로 눈에 들도록."""
    import penalty as P
    P.use_joiner(P.make_joiner(gap_for, corpus))
    pen, dropped = P.build(docs)
    law = next((d for d in docs if d.get("법령명") == P.LAW), None)
    if not law:
        return 0, dropped
    n = 0
    for a in law.get("조문", []):
        v = pen.get(a["조번호"])
        if not v:
            continue
        slot = {}
        if v["항"]:
            slot["항"] = {str(k): [{x: y for x, y in it.items() if x != "일"} for it in lst]
                          for k, lst in sorted(v["항"].items())}
        if v["끝"]:
            slot["끝"] = [{x: y for x, y in it.items() if x != "일"} for it in v["끝"]]
        if slot:
            a["벌"] = slot
            n += 1
    return n, dropped


# 조문·별표에서 '예정' 단계가 갈아끼우는 자리
JSIG = ("제목", "본문", "항", "참고", "삭제")
BSIG = ("제목", "내용", "조각", "글")


def future_at(docs, day):
    """그 날짜에 효력이 있을 모습으로 조문·별표를 바꾼 사본을 만든다.
       단계는 그 날짜까지 차례로 덮어쓴다. 단계에 없는 자리는 지워진 것이다."""
    out = copy.deepcopy(docs)
    for d in out:
        for a in d.get("조문") or []:
            for st in a.get("예정") or []:
                if st["시행일"] <= day:
                    for k in JSIG:
                        if k in st:
                            a[k] = st[k]
                        else:
                            a.pop(k, None)
            a.pop("예정", None)
            a.pop("예정만", None)
        for t in d.get("별표") or []:
            for st in t.get("예정") or []:
                if st["시행일"] <= day:
                    for k in BSIG:
                        if k in st:
                            t[k] = st[k]
                        else:
                            t.pop(k, None)
            t.pop("예정", None)
            t.pop("예정만", None)
    return out


def future_days(docs):
    out = set()
    for d in docs:
        for a in d.get("조문") or []:
            for st in a.get("예정") or []:
                out.add(st["시행일"])
        for t in d.get("별표") or []:
            for st in t.get("예정") or []:
                out.add(st["시행일"])
    return sorted(out)


def attach_future_penalty(docs, corpus):
    """아직 시행 안 된 벌칙·과태료를 `벌예정` 으로 붙인다.

    오늘 벌칙이 없다고 비워 두면 「위험성평가를 안 해도 과태료가 없다」로 읽힌다.
    실제로는 2027-01-01 부터 1천만원이다. 그래서 그 날짜의 모습으로 한 번 더 캐서,
    오늘과 달라지는 조문에 '언제부터'를 달아 둔다. 가장 이른 날짜만 적는다."""
    days = future_days(docs)
    if not days:
        return 0
    cur = {(d["법령명"], a.get("조번호")): json.dumps(a.get("벌"), ensure_ascii=False, sort_keys=True)
           for d in docs for a in d.get("조문") or []}
    pristine = copy.deepcopy(docs)
    for d in pristine:
        for a in d.get("조문") or []:
            a.pop("벌", None)
    done, n = set(), 0
    for day in days:
        fdocs = future_at(pristine, day)
        attach_penalty(fdocs, corpus)
        for fd in fdocs:
            for fa in fd.get("조문") or []:
                key = (fd["법령명"], fa.get("조번호"))
                if key in done or not fa.get("벌"):
                    continue
                if json.dumps(fa["벌"], ensure_ascii=False, sort_keys=True) == cur.get(key):
                    continue
                for d in docs:
                    if d["법령명"] != fd["법령명"]:
                        continue
                    for a in d.get("조문") or []:
                        if a.get("조번호") == fa.get("조번호"):
                            a["벌예정"] = {"시행일": day, "벌": fa["벌"]}
                            done.add(key)
                            n += 1
    return n


def slim(docs):
    """앱이 쓰지 않는 필드를 덜어내고, 별표를 읽기 좋은 꼴로 바꾼다."""
    from delegation import attach
    attach(docs)
    from collect_changes import attach as attach_changes
    attach_changes(docs)
    corpus = build_corpus(docs)
    # 원문에 "삭제 &lt;2023. 11. 14.&gt;" 처럼 HTML 기호가 글자로 들어와 있는 제목이 있다.
    # 그대로 두면 앱이 한 번 더 바꿔 내보내 기호가 그대로 보인다. 여기서 풀어 준다.
    for d in docs:
        for a in d.get("조문") or []:
            if a.get("제목"):
                a["제목"] = html_mod.unescape(a["제목"])
        for t in d.get("별표") or []:
            for k in ("번호", "제목"):
                if t.get(k):
                    t[k] = html_mod.unescape(t[k])
    hit, dropped = attach_penalty(docs, corpus)
    print("벌칙·과태료를 붙인 조문 %d개%s" % (
        hit, (" (법에 없는 조 %d건은 건너뜀)" % len(dropped)) if dropped else ""))
    print("아직 시행 안 된 벌칙·과태료를 붙인 조문 %d개" % attach_future_penalty(docs, corpus))
    keep_doc = {"법령명", "약칭", "법령구분", "법령번호", "소관부처", "공포일", "시행일", "링크",
                "수집일", "조문", "별표", "약호", "단계", "군", "계", "예정일",
                "변경이력시작일", "변경이력기준일"}
    for d in docs:
        # 언제 받아온 원문인지는 앱이 화면에 보여 줘야 한다. 출처 문자열에서 날짜만 빼 둔다.
        m = re.search(r"수집일\s*(\d{4}-\d{2}-\d{2})", d.get("출처") or "")
        if m:
            d["수집일"] = m.group(1)
        for k in list(d):
            if k not in keep_doc:
                del d[k]
        for a in d.get("조문", []):
            for k in list(a):
                if k in ("개정이력", "참조조문"):
                    del a[k]
            if not a.get("본문"):
                a.pop("본문", None)
        # 서식(별지 서식 포함)은 빈칸을 채우는 서류 양식이라 현장에서 조문 찾듯 볼 일이 없다.
        # 원본이 이미지·HWP 라 글자만 남아 읽기도 어렵다. 별표만 싣는다.
        # 서식은 늘 별표 뒤에 있어 빼도 별표의 순번(책갈피 열쇠)은 그대로다.
        # 줄 잇기 문맥(corpus)은 서식까지 넣고 만든 뒤라 별표 결과도 전과 같다.
        if "별표" in d:
            d["별표"] = [b for b in d["별표"] if b["번호"].startswith("별표")]
        for b in d.get("별표", []):
            # 오늘 몫과 시행 예정 몫을 똑같이 다듬는다 — 예정도 표로 보여야 한다
            for slot in [b] + list(b.get("예정") or []):
                if not slot.get("내용"):
                    continue
                slot["내용"] = "\n".join(l.rstrip() for l in slot["내용"].split("\n")).strip("\n")
                kind, text = convert(slot["내용"])
                if kind == "글":
                    slot["내용"], slot["글"] = join(text.split(NL), corpus), 1
                    continue
                pieces = split_table(text, corpus)
                if pieces:
                    slot["조각"] = pieces
                    slot.pop("내용", None)
                else:
                    slot["내용"] = text
    return docs


ART_HEAD = """<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@600;700&family=Nanum+Gothic+Coding&display=swap">
<style>
:root{
  --font-ui:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;
  --font-serif:"Noto Serif KR","Apple SD Gothic Neo",serif;
  --font-mono:"Nanum Gothic Coding",monospace;
}
</style>"""

ART_LOADER = """async function loadLawText() {
  const b64 = document.getElementById("payload").textContent.trim();
  const raw = atob(b64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return await gunzip(bytes);
}"""


def bake_gz(raw):
    """같은 원문이면 어디서 구워도 같은 바이트가 나오게 굽는다.

    mtime 을 0으로 두는 것만으로는 모자란다. gzip 머리 10번째 칸은 구운 OS 인데,
    파이썬 3.13 부터 '알 수 없음'(0xFF)을 적고 그 전에는 3(유닉스)을 적는다.
    그 한 바이트 때문에 판(version)이 갈려, 법이 그대로여도 폰이 1.6MB를 다시 받는다.
    """
    gz = gzip.compress(raw, 9, mtime=0)
    return gz[:9] + b"\xff" + gz[10:]


def main():
    docs = slim(collect())
    payload = json.dumps(docs, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    gz = bake_gz(payload)
    b64 = base64.b64encode(gz).decode("ascii")

    with io.open(os.path.join(ROOT, "scripts", "app_template.html"), encoding="utf-8") as f:
        tpl = f.read()
    # 머리말이 없으면 브라우저가 글자 코드를 짐작한다 — 받아서 그냥 열면 글자가 깨져
    # 앱이 아예 뜨지 않는다. web/ 과 같은 꼴로 둘러 준다.
    cut = tpl.index("</style>") + len("</style>")
    html = ('<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n'
            + tpl[:cut] + "\n</head>\n<body>" + tpl[cut:] + "\n</body>\n</html>\n")
    from industry_rules import rules_json
    for mark, value in (
        ("__HEAD_EXTRA__", ART_HEAD),
        ("__PAYLOAD__", '<script id="payload" type="text/plain">%s</script>' % b64),
        ("__DATA_LOADER__", ART_LOADER),
        ("__TAIL_EXTRA__", ""),
        ("__INDUSTRY_RULES__", rules_json()),
        ("__APP_ICON__", icon_data()),
    ):
        assert mark in html, "템플릿에 %s 자리가 없습니다" % mark
        html = html.replace(mark, value)

    out_dir = os.path.join(ROOT, "dist")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, "산안법-조문찾기.html")
    assert html.startswith("<!doctype html>") and '<meta charset="utf-8">' in html[:200], \
        "단일 HTML 에 글자 코드 표시가 없습니다"
    with io.open(out, "w", encoding="utf-8") as f:
        f.write(html)

    arts = sum(len(d.get("조문", [])) for d in docs)
    tbls = sum(len(d.get("별표", [])) for d in docs)
    print("법령 %d건 · 조문 %d개 · 별표 %d개" % (len(docs), arts, tbls))
    print("원문 %.2fMB → gzip %.2fMB → HTML %.2fMB" % (
        len(payload) / 1e6, len(gz) / 1e6, os.path.getsize(out) / 1e6))
    print("→", out)


if __name__ == "__main__":
    main()
