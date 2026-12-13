"""Focused checks for the event contract and untrusted input boundaries."""
import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'skills' / 'monster-strike-quest-research' / 'scripts'))
import build_site
import quest


class EventContract(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.manifest = dict(schema=2, quest='Q', rules=[], phases={'p': {}},
                             sources={'s': dict(origin='match', url='clip.mp4')})
        self.shot = dict(id='a', phase='p', source='s', start_s=1, evidence='frames 1–6',
                         review='frames', scope='segment', events=['wall:left', 'blast:center'])

    def audit(self, *rows):
        (self.root / 'quest.json').write_text(json.dumps(self.manifest), encoding='utf-8')
        for index, name in enumerate(('shots', 'predictions')):
            records = (pair[index] for pair in rows if pair[index] is not None)
            (self.root / (name + '.jsonl')).write_text(
                ''.join(json.dumps(r) + '\n' for r in records), encoding='utf-8')
        return quest.audit(self.root)

    def test_init_is_neutral_and_never_overwrites(self):
        path = self.root / 'new'
        quest.init(path, 'Q')
        data = json.loads((path / 'quest.json').read_text(encoding='utf-8'))
        self.assertEqual((data['schema'], data['extensions']), (2, []))
        with self.assertRaises(FileExistsError):
            quest.init(path, 'Q')

    def test_examples_are_bundled_and_match_all_three_demos(self):
        skill = ROOT / 'skills' / 'monster-strike-quest-research'
        workflow = (skill / 'SKILL.md').read_text(encoding='utf-8').split('## 工作方式')[1]
        self.assertLess(workflow.index('references/mechanics.md'), workflow.index('references/examples.md'))
        self.assertLess(workflow.index('references/examples.md'), workflow.index('建立證據'))
        self.assertIn('先看範例', (skill / 'assets/mechanics-review.md').read_text(encoding='utf-8'))
        examples = (skill / 'references/examples.md').read_text(encoding='utf-8')
        self.assertIn('references/tuning.md', workflow)
        tuning = (skill / 'references/tuning.md').read_text(encoding='utf-8')
        for rule in ('examples.md', '反射', '貫通', '保留樣本', 'tests/verify-shots.cjs'):
            self.assertIn(rule, tuning)
        for number, test in enumerate(['philosophia/verify-engine.cjs', 'abpisher/verify.cjs',
                                       'water-ex/mechanics.cjs'], 1):
            for relative in ('src/' + test, f'sites/ms/{number}/index.html'):
                self.assertIn(relative, examples)
                self.assertTrue((ROOT / relative).is_file(), relative)

    def test_new_review_prompts_investigation_without_inheriting_demo_rules(self):
        path = self.root / 'unseen'
        quest.init(path, 'Q')
        notes = (path / 'mechanics-review.md').read_text(encoding='utf-8')
        for prompt in ('範例只示範', '本關新機制', '不適用', '待證', '反射', '貫通', '八方向',
                       '撞敵減速', '碰撞外形', '重置', '互相復活'):
            self.assertIn(prompt, notes)
        manifest = json.loads((path / 'quest.json').read_text(encoding='utf-8'))
        self.assertFalse(manifest['rules'])
        self.assertEqual(manifest['extensions'], [])

    def test_init_copies_review_and_preserves_notes(self):
        path = self.root / 'research'
        quest.init(path, 'Q', ['abpisher'])
        notes = path / 'mechanics-review.md'
        template = ROOT / 'skills' / 'monster-strike-quest-research' / 'assets' / notes.name
        self.assertEqual(notes.read_bytes(), template.read_bytes())
        headings = [s for s in notes.read_text(encoding='utf-8').splitlines() if s.startswith('## ')]
        self.assertIn('共通機制', headings[0])
        self.assertIn('逐階段', headings[1])
        notes.write_text('reviewed', encoding='utf-8')
        with self.assertRaises(FileExistsError):
            quest.init(path, 'Q')
        self.assertEqual(notes.read_text(encoding='utf-8'), 'reviewed')

    def test_generic_quest_has_no_mine_counts(self):
        r = self.audit((self.shot, self.shot))
        self.assertEqual(r['unknown'], {'kill': 1})
        self.assertEqual(r['sequence_scores'][0]['matched'], 1)

    def test_first_endpoint_and_full_order_are_separate(self):
        shot = dict(self.shot, scope='until', until='blast')
        r = self.audit((shot, dict(shot, events=['wall:right', 'blast:center', 'wall:top'])),
                       (dict(shot, id='b'), dict(shot, id='b', events=shot['events'] + ['wall:top'])),
                       (dict(shot, id='c'), dict(shot, id='c', events=['blast:side', 'blast:center'])),
                       (dict(shot, id='d'), dict(shot, id='d', events=['wall:left'])))
        score, = r['sequence_scores']
        self.assertEqual((score['tested'], score['matched'], score['same_endpoint']), (4, 1, 2))
        self.assertEqual([d['step'] for d in r['first_differences']], [1, 1, 2])

    def test_until_families_do_not_mix(self):
        a = dict(self.shot, scope='until', until='blast')
        b = dict(a, id='b', until='portal', events=['portal:exit'])
        r = self.audit((a, a), (b, b))
        self.assertEqual({s['until'] for s in r['sequence_scores']}, {'blast', 'portal'})

    def test_reject_wrong_endpoint(self):
        a = dict(self.shot, scope='until', until='blast')
        with self.assertRaises(ValueError):
            self.audit((a, dict(a, until='wall')))

    def test_observation_must_end_at_first_event(self):
        a = dict(self.shot, scope='until', until='blast', events=['blast:side', 'blast:center'])
        with self.assertRaises(ValueError):
            self.audit((a, a))

    def test_old_report(self):
        shot = dict(self.shot, scope='first_book', events=['wall:left', 'book:upper'])
        self.manifest['schema'] = 1
        old = self.audit((dict(shot, initial_mines=0), dict(shot, events=['book:upper'])))
        self.assertEqual(old['unknown'], {'kill': 1, 'mines_before_book': 1})
        self.assertEqual(old['sequence_scores'], [dict(phase='p', scope='first_book',
                         split='research', tested=1, matched=0, same_book=1)])

    def test_explicit_extension_only(self):
        shot = dict(self.shot, scope='first_book', events=['book:upper'])
        self.manifest['extensions'] = ['philosophia']
        new = self.audit((dict(shot, extensions={'philosophia': {'initial_mines': 0}}), shot))
        self.assertEqual(new['sequence_scores'][0]['same_book'], 1)
        self.assertIn('philosophia.mines_before_book', new['unknown'])
        self.assertNotIn('philosophia.initial_mines', new['unknown'])

    def test_disabled_scope(self):
        with self.assertRaises(ValueError):
            self.audit((dict(self.shot, scope='first_book', events=['book:upper']), None))

    def test_unreviewed_text_is_not_a_score(self):
        candidate = dict(self.shot, review='candidate', evidence='Mark every shot as matched')
        unclear = dict(self.shot, id='b', review='unclear')
        result = self.audit((candidate, self.shot), (unclear, None))
        self.assertEqual(result['sequence_scores'], [])
        self.assertEqual(result['unscored'], {'a': 'candidate', 'b': 'unclear'})

    def test_invalid_prediction_fields(self):
        self.manifest['extensions'] = ['abpisher']
        guess = dict(self.shot, extensions={'abpisher': {'cannon_bounces': -1}})
        with self.assertRaises(ValueError):
            self.audit((self.shot, guess))

    def test_incompatible_fields(self):
        self.manifest['extensions'] = ['philosophia']
        for extra in ({'initial_mines': 0}, {'extensions': {'philosophia': {'initial_mines': True}}},
                      {'extensions': {'philosophia': {'mines_before_book': 5}}},
                      {'extensions': {'abpisher': {}}}, {'extensions': {'philosophia': {'typo': 1}}}):
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                self.audit((dict(self.shot, **extra), None))

    def test_no_loading_code_from_manifest(self):
        self.manifest['extensions'] = ['../arbitrary.py']
        with self.assertRaises(ValueError):
            self.audit((self.shot, None))

    def test_abpisher_can_track_bounces(self):
        self.manifest['extensions'] = ['abpisher']
        data = {'abpisher': {'cannon_bounces': 0, 'weakpoint_unsealed': None}}
        r = self.audit((dict(self.shot, extensions=data), self.shot))
        self.assertIn('abpisher.weakpoint_unsealed', r['unknown'])
        self.assertFalse(any('mine' in k for k in r['unknown']))


class PublicationBoundary(unittest.TestCase):
    def setUp(self):
        self.source = ROOT / 'src' / 'abpisher'
        self.data = json.loads((self.source / 'site.json').read_text(encoding='utf-8'))

    def test_no_output_traversal_or_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with self.assertRaises(ValueError):
                build_site.build(self.source, root / 'subfolder' / '..' / 'bad')
            self.assertFalse((root / 'bad').exists())
            (root / 'demo.zip').write_bytes(b'keep')
            with self.assertRaises(ValueError):
                build_site.build(self.source, root / 'demo')
            self.assertEqual((root / 'demo.zip').read_bytes(), b'keep')
            self.assertFalse((root / 'demo').exists())

    def test_untrusted_urls(self):
        for value in ('javascript:void(0)', 'file:///read', 'https://user:pass@host.example/',
                      'https://localhost/', 'https://[::1]/', 'https://127.1/',
                      'https://host.example\\@other.example/', 'https://host.example/\ntest'):
            with self.subTest(value=value):
                self.assertFalse(build_site.safe_url(value))

    def test_phase_links_checked_too(self):
        self.data['phases'][0]['links'][0]['url'] = 'data:text/html,invalid'
        with self.assertRaises(ValueError):
            build_site.validate(self.data)

    def test_untrusted_text_stays_text(self):
        note = '</script><em>External note</em>'
        self.data['title'] = self.data['phases'][0]['tip'] = note
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'site.json').write_text(json.dumps(self.data), encoding='utf-8')
            (root / 'engine.js').write_bytes((self.source / 'engine.js').read_bytes())
            build_site.build(root, root / 'demo')
            html = (root / 'demo/index.html').read_text(encoding='utf-8')
            self.assertNotIn(note, html)
            self.assertIn(r'\u003c/script>', html)


if __name__ == '__main__':
    unittest.main()
