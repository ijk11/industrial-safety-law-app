# -*- coding: utf-8 -*-
import copy, unittest
import industry_rules as I


class IndustryRuleTests(unittest.TestCase):
    def setUp(self):
        self.data = I.load_rules()
        self.by_id = {p['id']: {**self.data['defaults'], **p} for p in self.data['profiles']}

    def test_catalogue_and_sources(self):
        self.assertEqual(len(self.data['groups']), 8)
        self.assertEqual(len(self.by_id), 99)
        self.assertEqual(len(self.data['sources']), 33)

    def test_direct_workers_and_contractor_inclusive_duties_are_separate(self):
        scope = self.data['counting']['duty_scope']
        for duty in ['responsible', 'coordinator', 'committee', 'regulations']:
            self.assertEqual(scope[duty], 'own')
        for duty in ['overall', 'rest', 'rest_special']:
            self.assertEqual(scope[duty], 'combined')

    def test_managers_and_company_total_are_distinct_counting_rules(self):
        scope = self.data['counting']['duty_scope']
        for duty in ['safety', 'safety_dedicated', 'safety_two', 'health', 'health_dedicated', 'health_two', 'health_people']:
            self.assertEqual(scope[duty], 'managers')
        self.assertEqual(scope['board'], 'company')
        groups = {g['id']: g for g in self.data['counting']['groups']}
        self.assertIn(['산업안전보건법 시행령', '제16조'], groups['managers']['refs'])
        self.assertIn(['산업안전보건법 시행령', '제20조'], groups['managers']['refs'])
        self.assertIn(['산업안전보건법 시행규칙', '제10조'], groups['managers']['refs'])

    def test_distinct_manufacturing_thresholds(self):
        self.assertEqual(self.by_id['food']['committee'], 100)
        self.assertEqual(self.by_id['metal']['committee'], 50)
        self.assertEqual(self.by_id['clothing']['responsible'], 100)
        self.assertEqual(self.by_id['food']['responsible'], 50)

    def test_industrial_repair_is_manufacturing_for_coordinator(self):
        self.assertTrue(self.by_id['industrial_repair']['coordinator'])

    def test_service_industries_not_assigned_generic_managers(self):
        p = self.by_id['software']
        self.assertEqual([p['responsible'], p['committee'], p['regulations']], [300, 300, 300])
        self.assertIsNone(p['safety'])
        self.assertIsNone(p['health'])
        self.assertEqual(self.by_id['photo_processing']['safety'], [100, 1000])

    def test_education_exceptions_are_not_all_professional_services(self):
        self.assertEqual(self.by_id['professional_service']['training'], 'normal')
        self.assertEqual(self.by_id['engineering']['training'], 'exceptSpecial')
        self.assertEqual(self.by_id['audio_publishing']['training'], 'normal')
        self.assertEqual(self.by_id['recording']['training'], 'under50')

    def test_changed_source_requires_review(self):
        data = copy.deepcopy(self.data)
        data['sources'][0]['해시'] = 'different-source'
        with self.assertRaisesRegex(ValueError, '원문이 바뀌었습니다'):
            I.validate(data)

    def test_missing_counting_basis_stops_build_instead_of_hiding_duty(self):
        data = copy.deepcopy(self.data)
        del data['counting']['duty_scope']['health']
        with self.assertRaisesRegex(ValueError, '빠졌거나'):
            I.validate(data)


if __name__ == '__main__':
    unittest.main()
