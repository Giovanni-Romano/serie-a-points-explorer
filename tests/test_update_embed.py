"""Regression checks for validation and multi-page snapshot updates."""

import copy
import importlib.util
import json
from pathlib import Path
import re
import tempfile
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("updater", ROOT / "scripts/update-embed.py")
updater = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(updater)


def embedded(html):
    return json.loads(re.search(r'<script id="embedded-data" type="application/json">(.*?)</script>', html, re.S)[1])


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.html = (ROOT / "overview.html").read_text(encoding="utf-8")
        self.data = embedded(self.html)
        self.current = self.data["seasons"][-1]
        self.rows = [["date", "home", "away", "ft_home", "ft_away"]] + [
            [date, self.current["teams"][home], self.current["teams"][away], str(hg), str(ag)]
            for date, home, away, hg, ag in self.current["matches"]
        ]

    def test_valid_quoted_csv_and_bom(self):
        text = "\ufeff" + "\r\n".join(
            ",".join('"' + value.replace('"', '""') + '"' for value in row)
            for row in self.rows
        )
        self.assertEqual(updater.build_current_season(updater.parse_rows(text), "2026-12-01"), self.current)
        self.assertEqual(updater.parse_rows('a,b\n"one,two","quoted ""word"""'),
                         [["a", "b"], ["one,two", 'quoted "word"']])

    def test_invalid_feeds_are_rejected(self):
        feeds = [[], self.rows + [self.rows[1]], self.rows + [["2027-01-01", "Milan", "Inter", "1", "0"]]]
        for column, value in [(0, "2026-11-31"), (0, "20261101"), (3, "-1"), (4, "")]:
            rows = copy.deepcopy(self.rows)
            rows[1][column] = value
            feeds.append(rows)
        feeds.append(self.rows + [self.rows[1][:-1]])
        inter = next(row for row in self.rows[1:] if "Inter" in row[1:3])
        feeds.append(self.rows + [["Internazionale" if value == "Inter" else value for value in inter]])
        for rows in feeds:
            with self.subTest(row=rows[-1] if rows else []), self.assertRaises(SystemExit):
                updater.build_current_season(rows, "2026-12-01")

    def test_unplayed_future_fixtures_are_skipped(self):
        rows = self.rows + [["2027-01-01", "Milan", "Inter", "", ""]]
        self.assertEqual(updater.build_current_season(rows, "2026-12-01"), self.current)

    def test_all_pages_validate_before_any_write(self):
        with tempfile.TemporaryDirectory() as directory:
            first, second = [Path(directory) / name for name in ("overview.html", "analysis.html")]
            first.write_text(self.html, encoding="utf-8")
            second.write_text("malformed page", encoding="utf-8")
            before = first.read_bytes()
            with self.assertRaises(SystemExit):
                updater.update_files([first, second], self.current, "2026-12-02")
            self.assertEqual(first.read_bytes(), before)
            self.assertEqual(second.read_text(), "malformed page")

    def test_current_only_marker_snapshot_can_be_refreshed(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "early-season.html"
            path.write_text((ROOT / "early-season.html").read_text(), encoding="utf-8")
            updater.update_files([path], self.current, "2026-12-02")
            embedded = json.loads(re.search(r'<script id="embedded-data" type="application/json">(.*?)</script>', path.read_text(), re.S)[1])
            self.assertEqual(embedded["seasons"], [self.current])
            self.assertEqual(embedded["retrieved"], "2026-12-02")

    def test_write_failure_restores_first_page(self):
        with tempfile.TemporaryDirectory() as directory:
            paths = [Path(directory) / name for name in ("overview.html", "analysis.html")]
            for path in paths:
                path.write_text(self.html, encoding="utf-8")
            original = paths[0].read_bytes()
            replace = updater.os.replace
            calls = 0

            def fail_second(source, target):
                nonlocal calls
                calls += 1
                if calls == 2:
                    raise OSError("simulated second-file failure")
                replace(source, target)

            with mock.patch.object(updater.os, "replace", side_effect=fail_second), self.assertRaises(OSError):
                updater.update_files(paths, self.current, "2026-12-02")
            for path in paths:
                self.assertEqual(path.read_bytes(), original)
            self.assertEqual(set(Path(directory).iterdir()), set(paths))

    def test_rewrite_preserves_history_and_other_page_content(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "overview.html"
            path.write_text(self.html, encoding="utf-8")
            updated = updater.prepare_update(path, self.current, "2026-12-02")
            before = self.html.replace('"retrieved":"2026-12-01"', '"retrieved":"2026-12-02"', 1)
            self.assertEqual(updated, before)
            self.assertEqual(embedded(updated)["seasons"], self.data["seasons"])
            updater.update_files([path], self.current, "2026-12-02")
            self.assertEqual(path.read_text(encoding="utf-8"), updated)

    def test_incomplete_snapshot_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "overview.html"
            path.write_text(self.html, encoding="utf-8")
            incomplete = copy.deepcopy(self.current)
            incomplete["matches"].pop()
            with self.assertRaises(SystemExit):
                updater.prepare_update(path, incomplete, "2026-12-01")


if __name__ == "__main__":
    unittest.main()
