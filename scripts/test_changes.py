# -*- coding: utf-8 -*-
"""변경 시행일을 엉뚱한 조문에 붙이거나 공포일로 자르지 않는지 검사한다."""
import json, unittest
from unittest.mock import patch
import collect_changes as C


class ChangeHistoryTests(unittest.TestCase):
    def test_branch_article_number(self):
        self.assertEqual(C.article_no("003802"), "제38조의2")
        with self.assertRaises(ValueError):
            C.article_no("38")

    def test_deferred_effective_date(self):
        versions = [{"법령정보": {"공포일자": "20200101"}, "조문정보": {"jo": {
            "조문번호": "000100", "조문개정일": "20200101", "조문시행일": "20260101"}}}]
        with patch.object(C.F, "search", return_value={"법령ID": "001766"}), patch.object(C, "pages", return_value=versions):
            events, _ = C.law_events({"법령명": "검사"}, "2025-12-19", "2026-11-29")
        self.assertEqual(events, {"제1조": {"2026-01-01"}})

    def test_effective_window_and_duplicates(self):
        out = {}
        for day in ("20251218", "20251219", "20261219", "20261220", "20261219"):
            C.add(out, "제1조", day, "2025-12-19", "2026-12-19")
        self.assertEqual(out, {"제1조": {"2025-12-19", "2026-12-19"}})

    def test_notice_only_changed_articles(self):
        cur = {"법령명": "검사", "공포일": "2026-01-01", "시행일": "2026-02-01",
               "출처": "ID=22", "조문": [{"조번호": "제1조", "본문": "같은 본문"},
                                          {"조번호": "제2조", "본문": "바뀐 본문"}]}
        old = {"조문": [{"조번호": "제1조", "본문": "같은\n본문"},
                         {"조번호": "제2조", "본문": "이전 본문"}]}
        versions = [{"행정규칙명": "검사", "발령일자": "20200101", "시행일자": "20200101", "행정규칙일련번호": "11"},
                    {"행정규칙명": "검사", "발령일자": "20260101", "시행일자": "20260201", "행정규칙일련번호": "22"}]
        with patch.object(C, "pages", return_value=versions), patch.object(C.F, "parse_admrul", return_value=old):
            events, _ = C.notice_events(cur, "2025-12-19", "2026-11-29")
        self.assertEqual(events, {"제2조": {"2026-02-01"}})

    def test_source_hash_ignores_only_generated_links(self):
        doc = {"법령명": "검사", "조문": [{"조번호": "제1조", "본문": "원문"}]}
        built = json.loads(json.dumps(doc)); built["약호"] = "법"; built["조문"][0]["위임"] = []
        self.assertEqual(C.fingerprint(doc), C.fingerprint(built))
        built["조문"][0]["본문"] = "다른 판"
        self.assertNotEqual(C.fingerprint(doc), C.fingerprint(built))


if __name__ == "__main__":
    unittest.main()
