#!/usr/bin/env python3
"""Build Code/data/act2-trade.json from the author's Act II workbook.

Source: outputs/act2-trade-20261201/第二幕贸易数据.xlsx, sheet "IMF逐年数据"
(IMF IMTS, goods exports FOB, current USD, 1960-2025; one row per exporter and year).
The workbook's own columns are copied, not recomputed:
  L  share of exports going to the listed former colonial power(s)
  M  map class (the author's fixed bins, sheet "方法与图例")
  N  availability (why a year has no value)
Only the values the map needs are kept; the workbook stays the record.

Run from the project root:  python3 Code/tools/act2/build_trade.py
Standard library only (the workbook is read straight from its XML).
"""
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / 'outputs/act2-trade-20261201/第二幕贸易数据.xlsx'
OUT = ROOT / 'Code/data/act2-trade.json'
NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
      'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}

# Map class (column M) -> one character per year.
BIN = {'0%': '0', '很低': '1', '较低': '2', '中等': '3', '较高': '4', '很高': '5', '无数据': 'n', '不适用': 'x'}
# Availability (column N) for the years without a value -> short code shown in the tooltip.
WHY = {'缺前宗主国出口': 'missing', '早于计算起点': 'before', '独立或建国当年': 'founding'}

# Former colonial powers in the workbook (column E codes) and the Act I catalog id that
# carries the same homeland colour (Code/data/act1-frames.json powers[]).
POWERS = {
    'GBR': ('United Kingdom', 'gw-200'), 'FRA': ('France', 'gw-220'), 'ESP': ('Spain', 'gw-230'),
    'PRT': ('Portugal', 'gw-235'), 'BEL': ('Belgium', 'gw-211'), 'NLD': ('Netherlands', 'gw-210'),
    'USA': ('United States', 'gw-2'), 'DNK': ('Denmark', 'gw-390'), 'ITA': ('Italy', 'gw-325'),
    'JPN': ('Japan', 'gw-740'), 'AUS': ('Australia', 'gw-900'), 'NZL': ('New Zealand', 'gw-920'),
    'ZAF': ('South Africa', 'gw-560'), 'EGY': ('Egypt', 'gw-651'),
}


def load(fn, wanted):
    z = zipfile.ZipFile(fn)
    ss = [''.join(t.text or '' for t in si.iter('{%s}t' % NS['m']))
          for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS)]
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    for sh in wb.find('m:sheets', NS):
        if sh.get('name') != wanted:
            continue
        tgt = rels[sh.get('{%s}id' % NS['r'])].lstrip('/')
        tgt = tgt if tgt.startswith('xl/') else 'xl/' + tgt
        rows = []
        for row in ET.fromstring(z.read(tgt)).iter('{%s}row' % NS['m']):
            vals = {}
            for c in row.findall('m:c', NS):
                col = re.match(r'[A-Z]+', c.get('r')).group()
                v, t = c.find('m:v', NS), c.get('t')
                if t == 'inlineStr':
                    vals[col] = ''.join(x.text or '' for x in c.iter('{%s}t' % NS['m']))
                elif v is not None:
                    vals[col] = ss[int(v.text)] if t == 's' else v.text
            rows.append(vals)
        return rows
    sys.exit(f'sheet {wanted} not found in {fn}')


def main():
    rows = load(SRC, 'IMF逐年数据')
    head = next(i for i, r in enumerate(rows) if r.get('B') == '出口国代码')
    years = list(range(1960, 2026))
    countries = {}
    for r in rows[head + 1:]:
        code, year = r.get('B'), r.get('D')
        if not code or not year or not year.isdigit():
            continue
        y = int(year)
        c = countries.setdefault(code, {
            'name': r.get('C'), 'former': (r.get('E') or '').split('+'), 'first': int(r.get('F') or 0),
            'share': [None] * len(years), 'bin': ['x'] * len(years), 'why': {},
        })
        i = y - years[0]
        b = BIN.get(r.get('M'))
        if b is None:
            sys.exit(f'{code} {y}: unknown map class {r.get("M")!r}')
        c['bin'][i] = b
        s = r.get('L')
        if b in '012345':
            c['share'][i] = round(float(s), 5)
        else:
            why = WHY.get(r.get('N'))
            if why and why != 'before':
                c['why'][str(y)] = why
    for c in countries.values():
        c['bin'] = ''.join(c['bin'])
        if not c['why']:
            del c['why']
        unknown = [p for p in c['former'] if p not in POWERS]
        if unknown:
            sys.exit(f'{c["name"]}: former power {unknown} has no entry in POWERS')
    out = {
        '_note': ('Act II trade layer, built by Code/tools/act2/build_trade.py from the author\'s workbook '
                  'outputs/act2-trade-20261201/第二幕贸易数据.xlsx (sheet IMF逐年数据). share: column L, the '
                  'share of goods exports (FOB, current USD) going to the former colonial power(s) in `former` '
                  '(summed when there are several); bin: column M, one character per year from `years[0]`: '
                  '0 verified 0%, 1 above 0 to under 5%, 2 5-15%, 3 15-25%, 4 25-50%, 5 50-100%, n no data '
                  '(why: missing = no reported exports to the former power, founding = year of independence), '
                  'x not counted yet (before `first`, the first full calendar year after independence). '
                  'Do not edit by hand: change the workbook and rerun the tool.'),
        'source': {
            'label': 'IMF IMTS (International Trade in Goods by Partner Country)',
            'citation': '"International Trade in Goods (by Partner Country) (IMTS)." IMF Data, International Monetary Fund, data.imf.org/Datasets/IMTS. Accessed 1 Dec. 2026.',
            'workbook': 'outputs/act2-trade-20261201/第二幕贸易数据.xlsx',
        },
        'years': [years[0], years[-1]],
        # Class names as in the author's Trading Data.xlsx (column Category); ranges as in 方法与图例.
        'bins': [
            {'key': '0', 'name': 'Zero', 'label': '0% (verified)', 'lo': 0, 'hi': 0},
            {'key': '1', 'name': 'Very low', 'label': 'under 5%', 'lo': 0, 'hi': 0.05},
            {'key': '2', 'name': 'Low', 'label': '5 – 15%', 'lo': 0.05, 'hi': 0.15},
            {'key': '3', 'name': 'Moderate', 'label': '15 – 25%', 'lo': 0.15, 'hi': 0.25},
            {'key': '4', 'name': 'High', 'label': '25 – 50%', 'lo': 0.25, 'hi': 0.5},
            {'key': '5', 'name': 'Very high', 'label': '50 – 100%', 'lo': 0.5, 'hi': 1},
        ],
        'powers': {k: {'name': v[0], 'gw': v[1]} for k, v in POWERS.items()},
        'countries': dict(sorted(countries.items())),
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'{OUT.relative_to(ROOT)}: {len(countries)} countries, {OUT.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
