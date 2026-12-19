# -*- coding: utf-8 -*-
"""수록된 원문 판까지의 조문별 변경 시행일을 수집한다.

LAW_API_OC를 설정하고 python scripts/collect_changes.py 실행.
법령은 lsJoHstInf의 조문시행일, 행정규칙은 연혁 판의 본문 차이를 사용한다.
원문은 갱신하지 않는다. API 인증값은 결과물에 저장하지 않는다.
"""
import concurrent.futures, datetime, hashlib, json, os, pathlib, re, sys
import fetch_laws as F

ROOT = pathlib.Path(F.ROOT)
OUT = ROOT / "data" / "changes.json"


def fingerprint(doc):
    raw = {k: v for k, v in doc.items() if k not in ("약호", "단계", "군", "계")}
    raw["조문"] = [{k: v for k, v in a.items() if k != "위임"} for a in raw.get("조문", [])]
    return hashlib.sha256(json.dumps(raw, ensure_ascii=False, sort_keys=True,
                                    separators=(",", ":")).encode()).hexdigest()


def many(x):
    return x if isinstance(x, list) else [x] if x else []


def pages(target, **kw):
    out, page = [], 1
    while True:
        raw = F.api("lawSearch", target, display=100, page=page, **kw)
        body = raw[next(iter(raw))]
        if body.get("resultCode", "00") != "00":
            raise ValueError("API 조회 실패: " + str(body.get("resultMsg")))
        part = many(body.get("law") or body.get("admrul"))
        out.extend(part)
        if len(out) >= int(body.get("totalCnt") or 0):
            return out
        if not part:
            raise ValueError("API 결과 페이지가 중간에 비었습니다.")
        page += 1


def article_no(code):
    if not re.fullmatch(r"\d{6}", str(code)):
        raise ValueError("조번호 형식 오류: " + str(code))
    no, branch = int(code[:4]), int(code[4:])
    return "제%d조" % no + ("의%d" % branch if branch else "")


def add(events, no, day, since, until):
    if re.fullmatch(r"\d{8}", str(day)):
        day = F.fmt_date(str(day))
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(day)) and since <= day <= until:
        datetime.date.fromisoformat(day)
        events.setdefault(no, set()).add(day)


def law_events(doc, since, until):
    hit = F.search("law", doc["법령명"])
    events = {}
    # 공포일로 기간을 잘라 버리면 오래전에 공포되고 늦게 시행된 조문이 빠진다.
    for version in pages("lsJoHstInf", ID=hit["법령ID"], fromRegDt="19000101", toRegDt=until.replace("-", "")):
        info = version.get("법령정보") or {}
        if str(info.get("공포일자") or "99999999") > until.replace("-", ""):
            continue
        for jo in many((version.get("조문정보") or {}).get("jo")):
            add(events, article_no(str(jo["조문번호"])), jo.get("조문시행일"), since, until)
    return events, "lsJoHstInf:ID=" + hit["법령ID"]


def signature(article):
    # 화면 줄바꿈만 달라진 판을 개정으로 세지 않는다. 내용·제목·장절은 비교한다.
    return tuple(re.sub(r"\s+", "", str(article.get(k) or ""))
                 for k in ("제목", "본문", "장", "절"))


def notice_events(doc, since, until):
    events = {}
    if doc["시행일"] < since and doc["공포일"] < since:
        return events, "admrul:수록 판의 마지막 시행일이 조회기간 이전"
    source_id = re.search(r"ID=(\d+)", doc["출처"]).group(1)
    versions = [v for v in pages("admrul", query=doc["법령명"], nw=2)
                if F.norm(v.get("행정규칙명")) == F.norm(doc["법령명"])
                and str(v.get("발령일자") or "99999999") <= doc["공포일"].replace("-", "")]
    versions.sort(key=lambda v: (v.get("시행일자", ""), v.get("발령일자", ""),
                                  v.get("행정규칙일련번호", "")))
    index = next((i for i, v in enumerate(versions)
                  if str(v["행정규칙일련번호"]) == source_id), None)
    if index is None:
        raise ValueError(doc["법령명"] + ": 수록된 판을 연혁에서 찾지 못했습니다.")
    versions = versions[:index + 1]
    parsed = {source_id: doc}

    def load(v):
        rid = str(v["행정규칙일련번호"])
        if rid not in parsed:
            parsed[rid] = F.parse_admrul(rid)
        return parsed[rid]

    for i, version in enumerate(versions):
        day = F.fmt_date(str(version.get("시행일자") or ""))
        if not since <= day <= until:
            continue
        cur = load(version)
        kind = version.get("제개정구분명") or ""
        if kind in ("전부개정", "제정"):
            changed = cur["조문"]
        else:
            if not i:
                raise ValueError(doc["법령명"] + ": 비교할 이전 판이 없습니다.")
            prev = {a["조번호"]: a for a in load(versions[i - 1])["조문"]}
            changed = [a for a in cur["조문"]
                       if a["조번호"] not in prev or signature(a) != signature(prev[a["조번호"]])]
        for a in changed:
            if a.get("조번호"):
                add(events, a["조번호"], day, since, until)
    return events, "admrul:ID=" + source_id + ":연혁 본문 대조"


def collect(path):
    doc = json.loads(path.read_text(encoding="utf-8"))
    until = re.search(r"수집일\s*(\d{4}-\d{2}-\d{2})", doc["출처"]).group(1)
    day = datetime.date.fromisoformat(until)
    since = day.replace(year=day.year - 1, day=min(day.day, 28))
    # 윤일 외에는 날짜를 그대로 유지한다.
    try:
        since = day.replace(year=day.year - 1)
    except ValueError:
        pass
    since = since.isoformat()
    events, source = (law_events if path.parent.name == "laws" else notice_events)(doc, since, until)
    present = {a.get("조번호") for a in doc["조문"]}
    events = {no: sorted(days) for no, days in events.items() if no in present}
    print("%s: %d개 조문" % (doc["법령명"], len(events)), flush=True)
    return {"법령명": doc["법령명"], "원문해시": fingerprint(doc), "시작일": since,
            "기준일": until, "출처": source, "조문": events}


def attach(docs):
    if not OUT.exists():
        raise ValueError("data/changes.json이 없습니다. collect_changes.py를 실행하세요.")
    data = json.loads(OUT.read_text(encoding="utf-8"))
    by_name = {F.norm(d["법령명"]): d for d in data["법령"]}
    for d in docs:
        entry = by_name.get(F.norm(d["법령명"]))
        if not entry or entry["원문해시"] != fingerprint(d):
            raise ValueError(d["법령명"] + ": 변경 이력이 원문 판과 다릅니다. collect_changes.py를 실행하세요.")
        d["변경이력시작일"], d["변경이력기준일"] = entry["시작일"], entry["기준일"]
        for a in d["조문"]:
            if a.get("조번호") in entry["조문"]:
                a["변경시행일"] = entry["조문"][a["조번호"]]
    from collect_comparisons import attach as attach_comparisons
    attach_comparisons(docs, by_name)


def main():
    if F.OC == "test":
        sys.exit("LAW_API_OC에 등록한 API 인증값을 설정하세요.")
    paths = sorted((ROOT / "data" / "laws").glob("*.json")) + sorted((ROOT / "data" / "notices").glob("*.json"))
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        docs = list(pool.map(collect, paths))
    OUT.write_text(json.dumps({"형식": 1, "법령": docs}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("→", OUT)
    from collect_comparisons import main as fetch_comparisons
    fetch_comparisons()


if __name__ == "__main__":
    main()
