#!/usr/bin/env python3
"""Build standalone site pages from shared templates, styles and JavaScript.

Run after editing src/*.js. Use --check to verify that committed pages are current.
The generated HTML files remain standalone and require no runtime dependencies.
"""

import argparse
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
PAGES = {
    "index": {"title": "Football, in perspective", "section": "home", "scripts": [], "data": False},
    "overview": {"title": "League overview", "section": "points", "scripts": ["common.js", "prior-calibration.js", "schedule.js", "overview.js"], "data": True},
    "analysis": {"title": "Position comparison", "section": "points", "scripts": ["common.js", "prior-calibration.js", "schedule.js", "analysis.js"], "data": True},
    "early-season": {"title": "Early-season signals", "section": "points", "scripts": ["common.js", "early-season-data.js", "early-season-math.js", "early-season.js"], "data": "current"},
    "boundaries": {"title": "Historical boundaries", "section": "points", "scripts": ["common.js", "boundaries-math.js", "boundaries.js"], "data": True},
    "methodology": {"title": "Methods", "section": "methods", "scripts": [], "data": False},
    "data": {"title": "Data & sources", "section": "data", "scripts": ["common.js", "data.js"], "data": True},
}


def validate_calibration(common):
    calibration = (ROOT / "src/prior-calibration.js").read_text(encoding="utf-8")
    cache = json.loads(re.search(r"const PRIOR_CALIBRATION = (\{.*\});", calibration, re.S)[1])
    model = (ROOT / "src/schedule.js").read_text(encoding="utf-8")
    canonical = common[common.index("const CANON"):common.index("function pointsForScore")]
    html = (ROOT / "analysis.html").read_text(encoding="utf-8")
    data = json.loads(re.search(r'<script id="embedded-data" type="application/json">(.*?)</script>', html, re.S)[1])
    last_year = max(season["y"] for season in data["seasons"])
    historical = json.dumps([season for season in data["seasons"] if season["y"] < last_year],
                            ensure_ascii=False, separators=(",", ":"))
    expected = {"modelSha256": model, "canonicalSha256": canonical, "dataSha256": historical}
    if any(cache[key] != hashlib.sha256(value.encode("utf-8")).hexdigest() for key, value in expected.items()):
        raise SystemExit("Prior calibration is stale. Run node scripts/calibrate-priors.cjs, then rebuild the pages.")


def build(check=False):
    common = (ROOT / "src/common.js").read_text(encoding="utf-8")
    validate_calibration(common)
    authoritative = (ROOT / "analysis.html").read_text(encoding="utf-8")
    raw_data = re.search(r'<script id="embedded-data" type="application/json">(.*?)</script>', authoritative, re.S)[1]
    data = json.loads(raw_data)
    early_file = ROOT / "src/early-season-data.js"
    if not early_file.exists():
        raise SystemExit("Run node scripts/build-early-season.cjs before building the pages.")
    early = json.loads(re.search(r"const EARLY_SEASON_DATA = (\{.*\});", early_file.read_text(), re.S)[1])
    inputs = {
        "modelSha256": (ROOT / "src/schedule.js").read_text(),
        "priorSha256": (ROOT / "src/prior-calibration.js").read_text(),
        "mathSha256": (ROOT / "src/early-season-math.js").read_text(),
        "canonicalSha256": common[common.index("const CANON"):common.index("function pointsForScore")],
        "tableSha256": common[common.index("function buildTable"):common.index("const $")],
        "dataSha256": json.dumps([s for s in data["seasons"] if s["y"] < max(s["y"] for s in data["seasons"])], ensure_ascii=False, separators=(",", ":")),
    }
    if any(early.get(key) != hashlib.sha256(value.encode()).hexdigest() for key, value in inputs.items()):
        raise SystemExit("Early-season data are stale. Run node scripts/build-early-season.cjs, then rebuild the pages.")
    base = (ROOT / "src/templates/base.html").read_text(encoding="utf-8")
    controls_template = (ROOT / "src/templates/controls.html").read_text(encoding="utf-8")
    schedule_controls = (ROOT / "src/templates/schedule-controls.html").read_text(encoding="utf-8")
    css = (ROOT / "src/site.css").read_text(encoding="utf-8")
    site = (ROOT / "src/site.js").read_text(encoding="utf-8")
    subnav = '<nav class="subnav" aria-label="Historical points" data-i18n-label="Historical points"><a href="./overview.html" {{current:overview}} data-i18n="League overview">League overview</a><a href="./analysis.html" {{current:analysis}} data-i18n="Position comparison">Position comparison</a><a href="./early-season.html" {{current:early-season}} data-i18n="Early-season signals">Early-season signals</a><a href="./boundaries.html" {{current:boundaries}} data-i18n="Historical boundaries">Historical boundaries</a></nav>'
    stale = []
    for page, config in PAGES.items():
        body = (ROOT / "src/pages" / (page + ".html")).read_text(encoding="utf-8")
        controls = controls_template.replace("{{controls-class}}", "overview-controls" if page == "overview" else "position-controls")
        position = '<label><span class="field-label" data-i18n="League position">League position</span><input id="n" type="number" min="1" max="20" value="1"></label>' if page == "analysis" else ''
        extra = '<label><span class="field-label" data-i18n="Positions">Positions</span><input id="pos" type="text" placeholder="1–20"><span class="field-help" data-i18n="Example: 1, 4–6, 20">Example: 1, 4–6, 20</span></label>' if page == "overview" else '<label><span class="field-label" data-i18n="Benchmark points">Benchmark points</span><input id="p" type="number" min="0" placeholder="Automatic" data-i18n-placeholder="Automatic"><span class="field-help" data-i18n="Optional; leave empty for the selected club">Optional; leave empty for the selected club</span></label>'
        controls = controls.replace("{{position-field}}", position).replace("{{extra-field}}", extra)
        body = body.replace("{{controls}}", controls).replace("{{subnav}}", subnav).replace("{{schedule-controls}}", schedule_controls)
        latest = max(season["y"] for season in data["seasons"])
        body = body.replace("{{seasons-count}}", str(len(data["seasons"]))).replace("{{latest-season}}", str(latest) + "–" + str(latest + 1)[-2:])
        data_script = '<script id="embedded-data" type="application/json">' + raw_data + '</script>' if config["data"] else ''
        if config["data"] == "current":
            snapshot = {"retrieved": data.get("retrieved"), "seasons": [s for s in data["seasons"] if s["y"] == latest]}
            data_script = '<script id="embedded-data" type="application/json">' + json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + '</script>'
        code = site + "\n" + "\n".join((ROOT / "src" / source).read_text(encoding="utf-8") for source in config["scripts"])
        html = base.replace("{{body}}", body).replace("{{title}}", config["title"]).replace("{{page}}", page)
        for name in PAGES:
            html = html.replace("{{current:" + name + "}}", 'aria-current="page"' if name == page else '')
        for section in ("points", "methods", "data"):
            html = html.replace("{{section:" + section + "}}", "true" if section == config["section"] else "false")
        html = html.replace("{{css}}", css).replace("{{data}}", data_script).replace("{{code}}", code)
        path = ROOT / (page + ".html")
        if not path.exists() or path.read_text(encoding="utf-8") != html:
            stale.append(path.name)
            if not check:
                path.write_text(html, encoding="utf-8")
    if check and stale:
        raise SystemExit("Generated pages are stale: " + ", ".join(stale))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    build(parser.parse_args().check)
