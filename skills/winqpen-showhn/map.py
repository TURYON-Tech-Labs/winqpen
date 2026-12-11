#!/usr/bin/env python3
"""map.py <posts.json> <map.json> <YYYY-MM-DD> "<since when>": a day of showcase/showhn/ (the library's folder): every Show HN post
on one map, by what its maker is fed up with. Writes <day>/day.json and lists the day in days.json. Run it
again when stories have been drawn: it counts those that have a voice.
posts.json is delta.py --show's. map.json: [{"name": "It keeps forgetting", "lone": {"<post>": "two to four words"},
"crowds": {"memory": [<post>, ...]}}], every post exactly once. Refused when one is left out or used twice."""
import html, json, re, sys
from pathlib import Path

def build(posts, spec):
    used = [int(i) for c in spec for i in [*c['lone'], *(x for v in c['crowds'].values() for x in v)]]
    missing, twice, unknown = sorted(set(range(len(posts))) - set(used)), sorted({i for i in used if used.count(i) > 1}), sorted(set(used) - set(range(len(posts))))
    if missing or twice or unknown: raise ValueError(f"missing: {[(i, posts[i]['title']) for i in missing]}; twice: {[(i, posts[i]['title']) for i in twice if i < len(posts)]}; no such post: {unknown}")
    def post(p):
        links = [u if re.match(r'https?://', u) else p['sources'][-1] for u in p['sources']]
        text = re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', html.unescape(p.get('text', '')))).strip()
        return {'id': p['sources'][-1].split('=')[-1], 'title': p['title'], 'points': p['points'], 'src': links[0], 'hn': links[-1], 'text': text if len(text) < 220 else text[:220].rsplit(' ', 1)[0] + '…'}
    return {'posts': [post(p) for p in posts], 'clusters': [{'name': c['name'], 'lone': [[int(i), l] for i, l in c['lone'].items()], 'crowds': list(c['crowds'].items()), 'count': len(c['lone']) + sum(map(len, c['crowds'].values()))} for c in spec]}

if __name__ == '__main__':
    if sys.argv[1:] == ['--selftest']:
        p = [{'title': '</script>', 'points': 1, 'sources': ['javascript:x', 'https://h']}, {'title': 'b', 'points': 1, 'sources': ['https://h2']}]
        d = build(p, [{'name': 'n', 'lone': {'0': 'l'}, 'crowds': {'c': [1]}}])
        assert d['clusters'][0]['count'] == 2 and d['posts'][0]['src'] == 'https://h'
        try: build(p, [{'name': 'n', 'lone': {'0': 'l'}, 'crowds': {'c': [0]}}]); sys.exit('let a bad map through')
        except ValueError: sys.exit(print('ok'))
    if len(sys.argv) != 5: sys.exit(__doc__)
    pf, mf, day, since = sys.argv[1:]
    if not re.fullmatch(r'\d{4}-\d\d-\d\d', day): sys.exit('the day is YYYY-MM-DD')
    try: d = build(json.load(open(pf))['posts'], json.load(open(mf)))
    except ValueError as e: sys.exit(str(e))
    show = Path(__file__).resolve().parents[2] / 'showcase' / 'showhn'; out = show / day; out.mkdir(parents=True, exist_ok=True)
    d['date'] = since
    d['stories'] = [p['id'] for p in d['posts'] if (out / (p['id'] + '.m4a')).exists()]
    (out / 'day.json').write_text(json.dumps(d, ensure_ascii=False))
    (show / 'days.json').write_text(json.dumps([{'day': f.parent.name, 'posts': len(json.loads(f.read_text())['posts'])} for f in sorted(show.glob('*/day.json'), reverse=True)]))
    for c in d['clusters']: print(f"{c['count']:4} {c['name']} ({len(c['lone'])} one-offs)")
    print(f"{len(d['stories'])} of {len(d['posts'])} drawn")
