# -*- coding: utf-8 -*-
"""업종별 규모 기준과 대조한 원문 판을 검증한다."""
import hashlib, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]


def validate(data):
    groups = {g["id"] for g in data["groups"]}
    ids = [p["id"] for p in data["profiles"]]
    if len(ids) != len(set(ids)) or any(p["group"] not in groups for p in data["profiles"]):
        raise ValueError("업종 분류 식별자가 중복되거나 분류가 없습니다.")
    for p in data["profiles"]:
        rule = {**data["defaults"], **p}
        for k in ("responsible", "committee", "regulations", "overall"):
            if not isinstance(rule[k], int) or rule[k] < 5:
                raise ValueError(p["id"] + ": 잘못된 규모 기준 " + k)
        for k in ("safety", "health"):
            value = rule[k]
            if value is not None and (len(value) != 2 or value[0] < 5 or value[0] >= value[1]):
                raise ValueError(p["id"] + ": 잘못된 인원 구간 " + k)
    docs = {}
    for source in data["sources"]:
        name = source["법령명"]
        if name not in docs:
            docs[name] = json.loads((ROOT / "data/laws" / (name + ".json")).read_text(encoding="utf-8"))
        key = "조번호" if source["구분"] == "조문" else "번호"
        unit = next((x for x in docs[name][source["구분"]] if x[key] == source["번호"]), None)
        digest = hashlib.sha256(json.dumps(unit, ensure_ascii=False, sort_keys=True,
                                          separators=(",", ":")).encode()).hexdigest()
        if unit is None or digest != source["해시"]:
            raise ValueError(name + " " + source["번호"] + ": 업종별 기준의 원문이 바뀌었습니다. industry_rules.json을 대조·갱신하세요.")
    return data


def load_rules():
    return validate(json.loads((ROOT / "data/industry_rules.json").read_text(encoding="utf-8")))


def rules_json():
    # HTML script 안에 넣을 때에도 닫는 태그로 해석되지 않게 한다.
    return json.dumps(load_rules(), ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
