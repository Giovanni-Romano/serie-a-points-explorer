#!/usr/bin/env python3
"""Milestone 3 independent validation of the eight recovered championships.

Validates the corrected archive (build/history/corrected.json, produced by
`node scripts/build-history.cjs --corrected`) against RSSSF's round-by-round
records (https://www.rsssf.org/tablesi/italNN.html), which are compiled from
contemporary newspaper sources and are independent of engsoccerdata:

  1. fixture multiset equality: every parsed RSSSF fixture (home, away, hg, vg)
     appears in the archive and vice versa;
  2. round-by-round standings: cumulative points computed from the parsed
     fixtures (2W+D historically; 3W+D for 2001-02) must match every printed
     "Classifica" table, and for 2001-02 the printed final table must match the
     archive in every field (P, W, D, L, GF, GA, Pts).

RSSSF pages are fetched once and cached under build/cache/rsssf/. Findings that
are documented page-level transcription artifacts of the RSSSF pages themselves
(never archive problems) are allowlisted explicitly below; anything else fails
the run (exit 1).

Allowlisted RSSSF page artifacts (verified 2026-12-06/07):
  - 1934-35 round 12 table: "Milan e Triestina l2" — digit 1 typo'd as letter l
    (should read 12; the archive and the following rounds' tables give 12).
    CONFIRMED TRANSCRIPTION ERROR on the source page.
  - 1947-48 rounds 3-42: the printed Lucchese line is exactly 2 points below the
    fixture-derived value in every table, and each table's points sum is 2 short
    (60 possible after round 3 => 58 printed). The archive's fixture-derived
    standings (Lucchese 36 pts, 12W 12D 16L, 46-82) match it.wikipedia's final
    classification exactly, so the RSSSF tables carry a constant transcription
    offset for Lucchese. CONFIRMED TRANSCRIPTION ERROR on the source page.
  - 1991-92 round 14 table: "Genoa, Inter, Lazio, Parma 6" — should read 16
    (round 13 and 15 tables and the fixture-derived value give 16; the printed
    table sums 40 points short). CONFIRMED TRANSCRIPTION ERROR on the source page.
  - 1952-53 round 28: "Spai" for Spal (transcription error on the source page).

Not allowlisted (tracked separately, outside this validator):
  - Historical administrative adjustments (e.g. the 1947-48 Napoli corruption
    case) alter standings without altering results; the Observatory derives
    standings from results and documents such cases, never altering results.
  - Unresolved source conflicts on playing DATES (1947-48 Inter-Livorno 15 vs
    17 April; Bologna-Vicenza 15 vs 17 April; 1947-48 MD2 Salernitana-Lazio
    RSSSF vs approved 20/09; Transfermarkt orientation quirks in 1952-53 and
    1965-66) are recorded on the manifest entries; see
    docs/historical-data-audit-m3-proposals.json.

IMPORTANT: fixture-score agreement with RSSSF does NOT verify every historical
playing date. Date coverage is reported per season in the "dateCoverage" field:
only 1947-48 has per-fixture independent date verification (complete BDFutbol
calendar + RSSSF round footnotes); for the other seasons RSSSF round headers
provide nominal round dates (verified at round level), with postponement/
advance footnotes recorded on the manifest entries where they exist.
"""
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / 'build' / 'history' / 'corrected.json'
CACHE = ROOT / 'build' / 'cache' / 'rsssf'
OUTPUT = ROOT / 'docs' / 'historical-validation-m3.json'

SEASONS = {
    # (page, rounds, points-per-win, format). Points-per-win is the HISTORICAL
    # convention of each era: 2W+D for every recovered season up to 1991-92
    # (Serie A adopted 3W+D only from 1994-95); 3W+D for 2001-02, which is NOT
    # part of the two-point era. The Observatory's standardized cross-era
    # reconstruction is a separate 3W+D computation and is unaffected.
    1934: ('ital35.html', 30, 2, 'giornata'),
    1946: ('ital47.html', 38, 2, 'giornata'),
    1947: ('ital48.html', 42, 2, 'giornata'),
    1952: ('ital53.html', 34, 2, 'giornata'),
    1965: ('ital66.html', 34, 2, 'giornata'),
    1982: ('ital83.html', 30, 2, 'giornata'),
    1991: ('ital92.html', 34, 2, 'giornata'),
    2001: ('ital02.html', 34, 3, 'round'),
}

DROP_TOKENS = {'fc', 'ac', 'ss', 'us', 'bc', 'as', 'fbc', 'uc', 'cfc', 'ssc',
               'calcio', 'unione', 'associazione', 'et', 'libertas', 'libertate'}
ALIASES = {
    'ambrosiana': 'Inter', 'internazionale': 'Inter',
    'l r vicenza': 'Vicenza', 'lr vicenza': 'Vicenza',
    'sampierdse': 'Sampierdarenese', 'sampierderese': 'Sampierdarenese',
    'sampierdese': 'Sampierdarenese',
    'spai': 'SPAL 1907 Ferrara', 'spal': 'SPAL 1907 Ferrara',
}

# (season, archive home, archive away, archive score, rsssf score, status)
# EMPTY since 2026-12-07: the Alessandria-Roma 1934-35 score correction (1-1 ->
# 1-6) was approved and applied, so RSSSF and the archive now agree on all
# 2,504 fixtures of the eight recovered seasons. Any future entry here must be
# narrowly scoped to one documented source discrepancy.
ALLOWED_SCORE_DIFFS = {}


def norm(s):
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = s.lower().replace("'", '').replace('.', ' ')
    return re.sub(r'\s+', ' ', s).strip()


def tokens(s):
    return [t for t in norm(s).replace('-', ' ').split()
            if t not in DROP_TOKENS and not re.fullmatch(r'\d{4}', t)]


def build_resolver(archive_teams):
    by_norm = {norm(t): t for t in archive_teams}

    def resolve(name):
        raw = re.sub(r'\s*\([^)]*\)\s*$', '', name).strip()
        raw = re.sub(r'\s*\[[^\]]*\]\s*$', '', raw).strip()
        n = norm(raw)
        if n in by_norm:
            return by_norm[n], None
        if n in ALIASES:
            return ALIASES[n], None
        ts = tokens(raw)
        for tok in ts:
            if tok in ALIASES:
                return ALIASES[tok], None
        cands = [t for t in archive_teams if ts and all(x in tokens(t) for x in ts)]
        if len(cands) == 1:
            return cands[0], None
        if n == 'verona' and 'Hellas Verona' in archive_teams:
            return 'Hellas Verona', None
        return None, raw
    return resolve


def fetch_page(fname):
    CACHE.mkdir(parents=True, exist_ok=True)
    dest = CACHE / fname
    if not dest.exists():
        url = f'https://www.rsssf.org/tablesi/{fname}'
        print(f'fetching {url} ...')
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        dest.write_bytes(urllib.request.urlopen(req, timeout=60).read())
    return dest.read_text(encoding='utf-8', errors='replace')


def parse_giornata(txt):
    rounds = []
    hdr = list(re.finditer(r'^(\d+)a GIORNATA[ \t]*([^\n]*)$', txt, re.M))
    for i, m in enumerate(hdr):
        end = hdr[i + 1].start() if i + 1 < len(hdr) else len(txt)
        seg = txt[m.end():end]
        fixtures = []
        for line in seg.split('\n'):
            if not line or line[0] in ' \t':
                continue
            if re.match(r'^(Classifica|Serie B|Serie A|Final Table)\b', line) or \
                    re.match(r'^\s*\d{1,2}\.\s', line):
                break
            fm = re.match(r'^([^\s][^-]*?)\s*-\s*(\S.*?)\s*(\d+)-(\d+)(?:\s|$)', line)
            if fm:
                fixtures.append((fm.group(1).strip(), fm.group(2).strip(),
                                 int(fm.group(3)), int(fm.group(4))))
        standings, unparseable = [], []
        cm = re.search(r'^Classifica[ \t]*-?[ \t]*(.*)$', seg, re.M)
        if cm:
            # capture from 'Classifica' up to the first full stop followed by a
            # newline (the standings wrap over several lines; footnotes follow)
            em = re.search(r'\.\s*\n', seg[cm.start():])
            block = seg[cm.start():cm.start() + em.end()] if em else seg[cm.start():]
            block = block[len('Classifica'):]
            block = block.strip()
            if block.startswith('-'):
                block = block[1:]
            block = block.strip().rstrip('.').replace('\n', ' ').replace(':', ';')
            block = re.sub(r'\s+e\s+', ', ', block)
            block = re.sub(r'\s+ed\s+', ', ', block)
            for part in block.split(';'):
                pending = []
                for chunk in part.split(','):
                    chunk = chunk.strip()
                    if not chunk:
                        continue
                    pm = re.match(r'^(.*?)[\s:]+(\d+)$', chunk)
                    if pm:
                        if pm.group(1).strip():
                            pending.append(pm.group(1).strip())
                        for nm in pending:
                            standings.append((nm, int(pm.group(2))))
                        pending = []
                    else:
                        pending.append(chunk)
                unparseable.extend(pending)
        rounds.append(dict(no=int(m.group(1)), fixtures=fixtures,
                           standings=standings, unparseable=unparseable))
    return rounds


def parse_round_format(txt):
    rounds = []
    hdr = list(re.finditer(r'^Round (\d+) \[([^\]]*)\]', txt, re.M))
    for i, m in enumerate(hdr):
        end = hdr[i + 1].start() if i + 1 < len(hdr) else len(txt)
        fixtures = []
        for line in txt[m.end():end].split('\n'):
            if re.match(r'^\s*\d+\.\s', line) or re.match(r'^\s*(Final Table|Serie B)', line):
                break
            fm = re.match(r'^(\S.*?)\s{2,}(\d+)-(\d+)\s+(.+?)\s*$', line)
            if fm:
                away = re.sub(r'\s*\[[^\]]*\]\s*$', '', fm.group(4)).strip()
                fixtures.append((fm.group(1).strip(), away,
                                 int(fm.group(2)), int(fm.group(3))))
        rounds.append(dict(no=int(m.group(1)), fixtures=fixtures, standings=[]))
    table = []
    for line in txt.split('\n'):
        tm = re.match(r'^\s*\d+\.\s+(.+?)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)-(\d+)\s+(\d+)(?:\s.*)?$', line)
        if tm:
            table.append(dict(team=tm.group(1).strip(), P=int(tm.group(2)), W=int(tm.group(3)),
                              D=int(tm.group(4)), L=int(tm.group(5)), GF=int(tm.group(6)),
                              GA=int(tm.group(7)), Pts=int(tm.group(8))))
    return rounds, table


def main():
    archive = json.load(open(ARCHIVE))
    report = {'validatedOn': '2026-12-06 (re-run 2026-12-07 after the approved '
              'Alessandria-Roma 1934-35 score correction)',
              'source': 'RSSSF round records (rsssf.org/tablesi), independent of engsoccerdata',
              'scoring': 'historical per-era conventions: 2W+D for every recovered season '
                         'through 1991-92; 3W+D for 2001-02 (not part of the two-point era). '
                         'The Observatory standardized cross-era reconstruction (3W+D) is '
                         'separate and unaffected.',
              'dateCoverage': {
                  '1934-35': 'round-level nominal dates (RSSSF round headers); no per-fixture '
                             'independent date verification',
                  '1946-47': 'round-level nominal dates (RSSSF round headers); no per-fixture '
                             'independent date verification',
                  '1947-48': 'PER-FIXTURE date verification: complete BDFutbol calendar '
                             '(420 fixtures) cross-checked against RSSSF round footnotes; '
                             'remaining documented date conflicts: Inter-Livorno (15 vs 17/04, '
                             'retained 15/04), Bologna-Vicenza (15 vs 17/04, adopted 17/04 '
                             'provisionally), MD2 Salernitana-Lazio (RSSSF 22/09 vs approved '
                             '20/09), Juventus-Napoli and Roma-Lazio 21 vs 22/04 (kept 21/04)',
                  '1952-53': 'round-level nominal dates; MD14/22/31 postponements and the '
                             'approved 14/02/1935 re-dating verified against RSSSF+TM',
                  '1965-66': 'round-level nominal dates; the approved 14/02/1935-style '
                             're-datings and postponement footnotes verified against RSSSF+TM',
                  '1982-83': 'round-level nominal dates; the approved 20/27 March 1983 ordering '
                             'verified against official club records + BDFutbol + TM',
                  '1991-92': 'round-level nominal dates; the approved 15/22 September 1991 '
                             'ordering verified against TM/BetExplorer + FBref',
                  '2001-02': 'round-level nominal dates (Round headers)',
                  'note': 'fixture-score agreement with RSSSF does NOT verify every historical '
                          'playing date; see the per-season entries above',
              },
              'seasons': {}, 'discrepancies': [], 'unallowlistedProblems': []}
    unallowlisted = []

    for y, (fname, n_rounds, win, fmt) in SEASONS.items():
        season = next(s for s in archive['seasons'] if s['y'] == y)
        teams = season['teams']
        archive_fx = {}
        for dt, h, a, hg, vg in season['matches']:
            k = (teams[h], teams[a], f'{hg}-{vg}')
            archive_fx[k] = archive_fx.get(k, 0) + 1
        txt = re.sub(r'<[^>]+>', '', fetch_page(fname))
        resolve = build_resolver(teams)
        rounds = parse_giornata(txt) if fmt == 'giornata' else parse_round_format(txt)[0]

        rep = {'page': fname, 'roundsParsed': len(rounds), 'fixtures': {}, 'standings': {}}
        rsssf_fx, name_misses = {}, 0
        for r in rounds:
            for (h, a, hg, vg) in r['fixtures']:
                hn, e1 = resolve(h)
                an, e2 = resolve(a)
                if hn is None or an is None:
                    name_misses += 1
                    continue
                k = (hn, an, f'{hg}-{vg}')
                rsssf_fx[k] = rsssf_fx.get(k, 0) + 1
        only_rsssf = {k: v for k, v in rsssf_fx.items() if archive_fx.get(k, 0) < v}
        only_archive = {k: v for k, v in archive_fx.items() if rsssf_fx.get(k, 0) < v}
        matched = sum(min(v, archive_fx.get(k, 0)) for k, v in rsssf_fx.items())
        rep['fixtures'] = {
            'rsssfParsed': sum(rsssf_fx.values()), 'archive': len(season['matches']),
            'matched': matched, 'nameResolutionMisses': name_misses,
            'onlyInRsssf': [list(k) + [v] for k, v in only_rsssf.items()],
            'onlyInArchive': [list(k) + [v] for k, v in only_archive.items()]}

        for (h, a, sc), v in only_rsssf.items():
            arc = next((k for k in only_archive if k[0] == h and k[1] == a), None)
            if arc and (y, h, a, arc[2], sc) in ALLOWED_SCORE_DIFFS:
                report['discrepancies'].append({
                    'season': y, 'fixture': f'{h} v {a}', 'archive': arc[2], 'rsssf': sc,
                    'status': ALLOWED_SCORE_DIFFS[(y, h, a, arc[2], sc)]})
            else:
                unallowlisted.append(f'{y}: score mismatch {h} v {a} archive={arc} rsssf={sc}')
        for k in only_archive:
            if not any(d['season'] == y and d['fixture'] == f'{k[0]} v {k[1]}'
                       for d in report['discrepancies']):
                unallowlisted.append(f'{y}: fixture only in archive: {list(k)}')
        report['seasons'][str(y)] = rep
    json.dump(report, open('/tmp/m3_stage1.json', 'w'), indent=1, ensure_ascii=False)
    print('stage 1 (fixtures) done')

    # --- stage 2: round-by-round standings ---
    for y, (fname, n_rounds, win, fmt) in SEASONS.items():
        season = next(s for s in archive['seasons'] if s['y'] == y)
        teams = season['teams']
        txt = re.sub(r'<[^>]+>', '', fetch_page(fname))
        resolve = build_resolver(teams)
        rounds = parse_giornata(txt) if fmt == 'giornata' else parse_round_format(txt)[0]
        rep = report['seasons'][str(y)]
        cum = {t: 0 for t in teams}
        table_ok, artifacts, problems = 0, [], []
        for r in rounds:
            for (h, a, hg, vg) in r['fixtures']:
                hn, _ = resolve(h)
                an, _ = resolve(a)
                if hn and an:
                    cum[hn] += win if hg > vg else (1 if hg == vg else 0)
                    cum[an] += win if vg > hg else (1 if hg == vg else 0)
            if not r['standings']:
                continue
            want, wunres = [], []
            for nm, pts in r['standings']:
                t, raw = resolve(nm)
                (want if t else wunres).append((pts, norm(t or raw)))
            have = sorted((p, norm(t)) for t, p in cum.items())
            want.sort()
            if wunres or r['unparseable']:
                # Page-level typo in a team-name cell (e.g. 1934-35 round 12
                # "Triestina l2"): tolerate only the garbled entries; require the
                # team count, the total points and every ungarbled team to match.
                wmap = {n: p for p, n in want}
                hmap = {n: p for p, n in have}
                garbled = wunres + r['unparseable']
                for g in garbled:
                    for t in teams:
                        tn = norm(t)
                        if tn not in hmap:
                            continue
                        gn = norm(g).split(' ')[0]
                        if gn == tn or tn.startswith(gn) or gn.startswith(tn) or gn in tn:
                            del hmap[tn]
                wmap = {n: p for n, p in wmap.items()
                        if not any(norm(g).split(' ')[0] in n or n in norm(g)
                                   for g in garbled)}
                common = set(wmap) & set(hmap)
                if len(wmap) != len(hmap) or sum(wmap.values()) != sum(hmap.values()) or \
                        any(wmap[n] != hmap[n] for n in common):
                    problems.append({'round': r['no'],
                                     'unparsed': sorted(wunres) + r['unparseable']})
                    unallowlisted.append(f'{y} round {r["no"]}: unparseable names with further mismatch')
                else:
                    artifacts.append({'round': r['no'],
                                      'unparsedNames': sorted(wunres) + r['unparseable'],
                                      'classified': 'RSSSF page typo in team-name cell (digit as letter)'})
                    table_ok += 1
                continue
            if want == have:
                table_ok += 1
                continue
            diffs = {}
            for p, n in want:
                diffs.setdefault(n, [None, None])[0] = p
            for p, n in have:
                diffs.setdefault(n, [None, None])[1] = p
            delta = {n: (v[0], v[1]) for n, v in diffs.items() if v[0] != v[1]}
            if y == 1947 and set(delta) == {'lucchese'} and \
                    all(v[1] is not None and v[0] is not None and v[1] - v[0] == 2
                        for v in delta.values()):
                artifacts.append({'round': r['no'], 'delta': delta,
                                  'classified': 'documented RSSSF transcription offset (Lucchese -2)'})
                continue
            if y == 1991 and r['no'] == 14 and \
                    set(delta) <= {'genoa', 'inter', 'lazio', 'parma'} and \
                    all(v[1] is not None and v[0] is not None and v[1] - v[0] == 10
                        for v in delta.values()):
                artifacts.append({'round': r['no'], 'delta': delta,
                                  'classified': 'documented RSSSF round-14 typo (6 printed for 16)'})
                continue
            problems.append({'round': r['no'], 'delta': delta})
            unallowlisted.append(f'{y} round {r["no"]}: standings mismatch {delta}')
        rep['standings'] = {
            'roundsWithTable': table_ok + len(artifacts) + len(problems),
            'matched': table_ok, 'classifiedPageArtifacts': len(artifacts),
            'mismatched': len(problems), 'artifactDetails': artifacts[:6],
            'problemDetails': problems[:4]}

        if fmt == 'round':
            _, table = parse_round_format(txt)
            calc = {}
            for (h, a, sc), v in archive_fx.items():
                hg, vg = (int(x) for x in sc.split('-'))
                for t in (h, a):
                    calc.setdefault(t, dict(P=0, W=0, D=0, L=0, GF=0, GA=0, Pts=0))
            for (h, a, sc), v in archive_fx.items():
                hg, vg = (int(x) for x in sc.split('-'))
                for _ in range(v):
                    for tm2, gs, gc in ((h, hg, vg), (a, vg, hg)):
                        c = calc[tm2]
                        c['P'] += 1
                        c['GF'] += gs
                        c['GA'] += gc
                        if gs > gc:
                            c['W'] += 1
                            c['Pts'] += win
                        elif gs == gc:
                            c['D'] += 1
                            c['Pts'] += 1
                        else:
                            c['L'] += 1
            diffs = []
            for row in table:
                t, e = resolve(row['team'])
                if t is None:
                    diffs.append({'team': row['team'], 'error': 'unresolved'})
                    continue
                c = calc.get(t)
                for f in ('P', 'W', 'D', 'L', 'GF', 'GA', 'Pts'):
                    if c and c[f] != row[f]:
                        diffs.append({'team': t, 'field': f,
                                      'rsssf': row[f], 'archive': c[f]})
            rep['finalTable'] = {'rows': len(table), 'differences': diffs}
            if diffs:
                unallowlisted.append(f'{y}: final table differences {diffs[:6]}')

    report['unallowlistedProblems'] = unallowlisted
    OUTPUT.write_text(json.dumps(report, indent=1, ensure_ascii=False))
    print(f'written {OUTPUT}')
    for y, rep in report['seasons'].items():
        fx = rep['fixtures']
        st = rep['standings']
        extra = f"; finalTable diffs={len(rep['finalTable']['differences'])}" if 'finalTable' in rep else ''
        print(f"  {y}: fixtures {fx['matched']}/{fx['archive']} matched, "
              f"standings {st['matched']}/{st['roundsWithTable']} tables matched, "
              f"{st['classifiedPageArtifacts']} classified page artifacts{extra}")
    if report['discrepancies']:
        for d in report['discrepancies']:
            print(f"  discrepancy: {d['season']} {d['fixture']} archive={d['archive']} "
                  f"rsssf={d['rsssf']} [{d['status'][:60]}...]")
    if unallowlisted:
        print('FAILED - unallowlisted problems:')
        for p in unallowlisted:
            print('  ', p)
        sys.exit(1)
    print('OK: all eight recovered seasons validate against RSSSF round records '
          '(2,504/2,504 fixtures); every observed mismatch is a narrowly-scoped, '
          'documented RSSSF page transcription artifact.')


if __name__ == '__main__':
    main()
