# -*- coding: utf-8 -*-
"""업종별 규모 기준과 대조한 원문 판을 검증한다."""
import hashlib, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]


def validate(data):
    counting = data.get("counting", {})
    scope_ids = {g["id"] for g in counting.get("groups", [])}
    if scope_ids != {"own", "combined", "managers", "company"} or any(
            scope not in scope_ids for scope in counting.get("duty_scope", {}).values()):
        raise ValueError("상시근로자 인원 산정 범위 자료가 없거나 잘못되었습니다.")
    expected_duties = {"responsible", "coordinator", "committee", "regulations", "rest_special", "rest", "overall",
                       "safety", "safety_dedicated", "safety_two", "health", "health_dedicated", "health_two", "health_people", "board"}
    if set(counting.get("duty_scope", {})) != expected_duties:
        raise ValueError("인원 기준 의무의 산정 범위가 빠졌거나 검토되지 않은 의무가 있습니다.")
    if not counting.get("reviewed") or not counting.get("review_sources"):
        raise ValueError("인원 산정 범위의 검토일과 출처가 필요합니다.")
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
