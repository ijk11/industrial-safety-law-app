# -*- coding: utf-8 -*-
"""수록된 변경 이력에 해당하는 실제 이전·이후 조문을 모은다.

LAW_API_OC 설정 후 실행한다. 원문 판은 바꾸지 않으며, API 인증값은 저장하지 않는다.
"""
import concurrent.futures, functools, hashlib, json, pathlib, re, threading, urllib.parse
import collect_changes as C
import fetch_laws as F

OUT = C.ROOT / "data" / "comparisons.json"
CACHE = C.ROOT.parent / "comparison-cache"
FIELDS = ("조번호", "제목", "본문", "항", "참고", "삭제")
_original_api = F.api
_locks, _guard = {}, threading.Lock()


def cached_api(kind, target, **kw):
    CACHE.mkdir(exist_ok=True)
    key = hashlib.sha256(json.dumps([kind, target, kw], sort_keys=True).encode()).hexdigest()
    path = CACHE / (key + ".json")
    with _guard:
        lock = _locks.setdefault(key, threading.Lock())
    with lock:
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
        data = _original_api(kind, target, **kw)
        path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        return data


def snapshot(a):
    return {k: a[k] for k in FIELDS if k in a} if a is not None else None


def no_code(no):
    m = re.fullmatch(r"제(\d+)조(?:의(\d+))?", no)
    if not m:
        raise ValueError("조번호 형식 오류: " + no)
    return "%04d%02d" % (int(m[1]), int(m[2] or 0))


@functools.lru_cache(maxsize=None)
def law_document(mst, day):
    return F.parse_law(mst, day)


@functools.lru_cache(maxsize=None)
def notice_document(rid):
    return F.parse_admrul(rid)


def law_link(record):
    info = record["법령정보"]
    return "https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=" + str(info["법령일련번호"]) + "&efYd=" + str(record["조문정보"]["조문변경일"])


def law_article(record, no):
    jo, info = record["조문정보"], record["법령정보"]
    query = urllib.parse.parse_qs(urllib.parse.urlparse(jo["조문링크"]).query)
    mst = str(query.get("MST", [info["법령일련번호"]])[0])
    day = str(query.get("efYd", [jo["조문변경일"]])[0])
    doc = law_document(mst, day)
    return next((a for a in doc["조문"] if a["조번호"] == no), None)


def law_pairs(doc, entry):
    law_id = entry["출처"].split("ID=", 1)[1]
    result = {}
    for no, days in entry["조문"].items():
        raw = F.api("lawService", "lsJoHstInf", ID=law_id, JO=no_code(no))
        versions = C.many(raw[next(iter(raw))].get("law"))
        versions = [v for v in versions if str(v["법령정보"].get("공포일자") or "99999999") <= entry["기준일"].replace("-", "")]
        versions.sort(key=lambda v: (str(v["조문정보"]["조문변경일"]), str(v["법령정보"].get("공포일자")), int(v["법령정보"]["법령일련번호"])))
        by_day = {F.fmt_date(str(v["조문정보"]["조문변경일"])): v for v in versions}
        pairs = []
        for day in days:
            current = by_day.get(day)
            if current is None:
                raise ValueError(doc["법령명"] + " " + no + ": 변경 시행일의 원문 판을 찾지 못했습니다: " + day)
            earlier = sorted(d for d in by_day if d < day)
            previous = by_day[earlier[-1]] if earlier else None
            new = law_article(current, no)
            reason = current["조문정보"].get("변경사유", "")
            old = law_article(previous, no) if previous and reason not in ("본조신설", "제정") else None
            if new is None and old is None:
                raise ValueError(doc["법령명"] + " " + no + ": 비교할 본문이 없습니다.")
            pairs.append({"시행일": day, "전": snapshot(old), "후": snapshot(new),
                          "전출처": law_link(previous) if previous and old is not None else "", "후출처": law_link(current),
                          "설명": "신설" if old is None else "삭제" if new is None else ""})
        result[no] = pairs
    return result


def match_notice_before(article, previous, whole_revision):
    if whole_revision:
        same_title = [a for a in previous if a.get("제목") and a.get("제목") == article.get("제목")]
        if len(same_title) == 1:
            return same_title[0]
        return None
    return next((a for a in previous if a["조번호"] == article["조번호"]), None)


def notice_pairs(doc, entry):
    if not entry["조문"]:
        return {}
    rid = re.search(r"ID=(\d+)", doc["출처"])[1]
    versions = [v for v in C.pages("admrul", query=doc["법령명"], nw=2)
                if F.norm(v.get("행정규칙명")) == F.norm(doc["법령명"])
                and str(v.get("발령일자") or "99999999") <= doc["공포일"].replace("-", "")]
    versions.sort(key=lambda v: (v.get("시행일자", ""), v.get("발령일자", ""), str(v["행정규칙일련번호"])))
    at = next(i for i, v in enumerate(versions) if str(v["행정규칙일련번호"]) == rid)
    versions = versions[:at + 1]
    result = {no: [] for no in entry["조문"]}
    for i, version in enumerate(versions):
        day = F.fmt_date(str(version.get("시행일자") or ""))
        wanted = [no for no, days in entry["조문"].items() if day in days]
        if not wanted:
            continue
        current_id = str(version["행정규칙일련번호"])
        current = doc if current_id == rid else notice_document(current_id)
        previous_id = str(versions[i - 1]["행정규칙일련번호"]) if i else None
        previous = notice_document(previous_id)["조문"] if previous_id else []
        whole = version.get("제개정구분명") in ("전부개정", "제정")
        for no in wanted:
            new = next((a for a in current["조문"] if a["조번호"] == no), None)
            if new is None:
                raise ValueError(doc["법령명"] + " " + no + ": 개정 후 본문이 없습니다.")
            old = match_notice_before(new, previous, whole)
            note = "전부개정 · 같은 제목의 이전 조문과 비교" if whole and old else "전부개정 · 대응하는 이전 조문 없음" if whole else "신설" if old is None else ""
            result[no].append({"시행일": day, "전": snapshot(old), "후": snapshot(new),
                               "전출처": "https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=" + previous_id if previous_id else "",
                               "후출처": "https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=" + current_id, "설명": note})
    return result


def collect(path, history):
    doc = json.loads(path.read_text(encoding="utf-8"))
    entry = history[F.norm(doc["법령명"])]
    if entry["원문해시"] != C.fingerprint(doc):
        raise ValueError("변경 이력이 원문 판과 다릅니다: " + doc["법령명"])
    pairs = (law_pairs if path.parent.name == "laws" else notice_pairs)(doc, entry) if entry["조문"] else {}
    for no, days in entry["조문"].items():
        if set(days) != {p["시행일"] for p in pairs.get(no, [])}:
            raise ValueError(doc["법령명"] + " " + no + ": 비교할 판이 누락되었습니다.")
    print(doc["법령명"] + ": " + str(sum(len(v) for v in pairs.values())) + "개 비교", flush=True)
    return {"법령명": doc["법령명"], "원문해시": entry["원문해시"], "조문": pairs}


def attach(docs, histories):
    data = json.loads(OUT.read_text(encoding="utf-8"))
    by_name = {F.norm(d["법령명"]): d for d in data["법령"]}
    for d in docs:
        entry = by_name.get(F.norm(d["법령명"]))
        if not entry or entry["원문해시"] != histories[F.norm(d["법령명"])]["원문해시"]:
            raise ValueError(d["법령명"] + ": 비교 원문을 collect_comparisons.py로 갱신하세요.")
        for a in d["조문"]:
            if a.get("조번호") in entry["조문"]:
                a["변경비교"] = entry["조문"][a["조번호"]]


def main():
    if F.OC == "test":
        raise SystemExit("LAW_API_OC에 등록한 API 인증값을 설정하세요.")
    F.api = cached_api
    history = {F.norm(d["법령명"]): d for d in json.loads(C.OUT.read_text(encoding="utf-8"))["법령"]}
    paths = sorted((C.ROOT / "data" / "laws").glob("*.json")) + sorted((C.ROOT / "data" / "notices").glob("*.json"))
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        docs = list(pool.map(lambda p: collect(p, history), paths))
    OUT.write_text(json.dumps({"형식": 1, "법령": docs}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("→", OUT)


if __name__ == "__main__":
    main()
