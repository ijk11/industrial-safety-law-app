# -*- coding: utf-8 -*-
"""비교 대상의 실제 이전 판·번호 이동·수집 자료 누락을 검사한다."""
import json, unittest
from unittest.mock import patch
import collect_changes as C
import collect_comparisons as P


class ComparisonTests(unittest.TestCase):
    def test_moved_article_matches_title(self):
        old = [{"조번호": "제2조", "제목": "다른 내용"}, {"조번호": "제3조", "제목": "정의"}]
        result = P.match_notice_before({"조번호": "제2조", "제목": "정의"}, old, True)
        self.assertEqual(result["조번호"], "제3조")

    def test_full_revision_does_not_pair_unrelated_number(self):
        old = [{"조번호": "제2조", "제목": "다른 내용"}]
        self.assertIsNone(P.match_notice_before({"조번호": "제2조", "제목": "새 제목"}, old, True))

    def test_partial_revision_allows_title_change(self):
        old = [{"조번호": "제2조", "제목": "이전 제목"}]
        self.assertEqual(P.match_notice_before({"조번호": "제2조", "제목": "새 제목"}, old, False), old[0])

    def test_article_branch_code(self):
        self.assertEqual(P.no_code("제38조의2"), "003802")
        with self.assertRaises(ValueError):
            P.no_code("별표 3")

    def test_requested_effective_version_is_used(self):
        record = {"법령정보": {"법령일련번호": "22"}, "조문정보": {
            "조문변경일": "20260101", "조문링크": "/DRF/lawService.do?MST=22&efYd=20260101&JO=000200"}}
        doc = {"조문": [{"조번호": "제2조", "본문": "이 판의 본문"}]}
        with patch.object(P, "law_document", return_value=doc) as load:
            self.assertEqual(P.law_article(record, "제2조"), doc["조문"][0])
            load.assert_called_once_with("22", "20260101")

    def test_saved_comparisons_cover_history_without_credentials(self):
        history = {d["법령명"]: d for d in json.loads(C.OUT.read_text(encoding="utf-8"))["법령"]}
        pairs = json.loads(P.OUT.read_text(encoding="utf-8"))["법령"]
        self.assertEqual(len(pairs), len(history))
        for doc in pairs:
            expected = history[doc["법령명"]]
            self.assertEqual(doc["원문해시"], expected["원문해시"])
            for no, days in expected["조문"].items():
                actual = doc["조문"][no]
                self.assertEqual(set(days), {p["시행일"] for p in actual})
                for p in actual:
                    self.assertTrue(p["전"] or p["후"])
                    self.assertNotIn("OC=", p["전출처"] + p["후출처"])
                    self.assertEqual(p["후"]["조번호"], no)


if __name__ == "__main__":
    unittest.main()
