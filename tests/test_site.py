"""Structural checks for generated pages and section links."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import unittest
from urllib.parse import unquote, urlsplit

ROOT=Path(__file__).resolve().parents[1]
PAGES=['index.html','overview.html','analysis.html','methodology.html','data.html','early-season.html','boundaries.html']

class PageParser(HTMLParser):
    def __init__(self,text):
        super().__init__();self.ids=[];self.links=[];self.feed(text)
    def handle_starttag(self,tag,attributes):
        attrs=dict(attributes)
        if 'id' in attrs:self.ids.append(attrs['id'])
        if tag=='a' and 'href' in attrs:self.links.append(attrs['href'])

class SiteTests(unittest.TestCase):
    def test_unique_ids_and_local_navigation(self):
        pages={name:PageParser((ROOT/name).read_text()) for name in PAGES}
        for name,page in pages.items():
            with self.subTest(page=name):
                self.assertEqual([key for key,count in Counter(page.ids).items() if count>1],[])
                for link in page.links:
                    parts=urlsplit(link)
                    if parts.scheme or parts.netloc:continue
                    destination=unquote(parts.path).removeprefix('./') or name
                    self.assertIn(destination,pages,link)
                    if parts.fragment:self.assertIn(unquote(parts.fragment),pages[destination].ids,link)
    def test_methods_are_separate_from_result_pages(self):
        for name in ['overview.html','analysis.html']:
            text=(ROOT/name).read_text().split('<script id="app-code">')[0]
            self.assertNotIn('id="priors"',text)
            self.assertNotIn('id="validation"',text)
            self.assertIn('./methodology.html#adjustment',text)
    def test_data_pages_share_exact_snapshot(self):
        import re
        pattern=r'<script id="embedded-data" type="application/json">(.*?)</script>'
        snapshots=[re.search(pattern,(ROOT/name).read_text(),re.S)[1] for name in ['overview.html','analysis.html','data.html']]
        self.assertTrue(all(snapshot==snapshots[0] for snapshot in snapshots))
        import json
        full=json.loads(snapshots[0])
        early=json.loads(re.search(pattern,(ROOT/'early-season.html').read_text(),re.S)[1])
        self.assertEqual(early['seasons'],[season for season in full['seasons'] if season['y']==2026])
        self.assertNotIn('id="embedded-data"',(ROOT/'index.html').read_text())

if __name__=='__main__':unittest.main()
