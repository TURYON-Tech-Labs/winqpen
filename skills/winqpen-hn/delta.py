#!/usr/bin/env python3
"""delta.py [<date>] [--leads DIR]: the Hacker News stories of one morning against the morning before, as JSON: the
counts (new, stayed, dropped), and each story's title, points and its two links (the original, the HN thread).
DIR (or $WINQPEN_LEADS, or ./episodes/_briefs) holds <YYYY-MM-DD>/leads.md, each with a "## Hacker News" list:
    - 2913 pts · 805 comments · 2026-12-10T12:11 · Title
      <original url>  · thread https://news.ycombinator.com/item?id=<id>
delta.py [<date>] --show --out posts.json: every Show HN post since the last poll of an earlier day (the last 24 hours
when there is none), read from Hacker News itself. Saves them all, prints one line each: number|points|title|site|text.
delta.py --groups posts.json groups.json: checks {"group": [numbers]} holds every post exactly once, and adds each
group's count, points and links to groups.json. --selftest checks the parsing."""
import datetime, html, json, os, re, sys, urllib.request
from pathlib import Path

def stories(text):
    part = re.search(r'^## Hacker News.*?$(.*?)(?=^## |\Z)', text, re.M | re.S)
    out = {}
    for m in re.finditer(r'^-\s+(\d+) pts ·\s+(\d+) comments · (\S+) · (.*)\n\s+(\S+).*?(https://news\.ycombinator\.com/item\?id=(\d+))(?=\s|$)', part.group(1) if part else '', re.M):
        # the thread is the last HN link on the line (an Ask HN's original is its thread too)
        line = m.group(0).split('\n')[1]
        hn = re.search(r'thread (\S+id=(\d+))', line)
        if not hn: continue
        out[hn[2]] = {'title': m[4].strip(), 'points': int(m[1]), 'comments': int(m[2]), 'sources': list(dict.fromkeys([m[5], hn[1]]))}
    return out

def delta(was, now):
    new = sorted((now[k] for k in now if k not in was), key=lambda s: -s['points'])
    stayed = sorted(({**now[k], 'was': was[k]['points'], 'gained': now[k]['points'] - was[k]['points']} for k in now if k in was), key=lambda s: -s['gained'])
    return {'counts': {'new': len(new), 'stayed': len(stayed), 'dropped': len(set(was) - set(now))}, 'new': new, 'stayed': stayed, 'dropped': [was[k] for k in was if k not in now]}

def show_hn(since, until):
    """The Show HN posts between two times (UTC), most points first."""
    out, api = [], 'https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&hitsPerPage=1000&numericFilters='
    with urllib.request.urlopen(f'{api}created_at_i>{int(since.timestamp())},created_at_i<={int(until.timestamp())}', timeout=30) as f: hits = json.load(f)['hits']
    for h in hits:
        hn = f"https://news.ycombinator.com/item?id={h['objectID']}"
        out.append({'title': re.sub(r'^Show HN:\s*', '', h['title']), 'points': h['points'] or 0, 'comments': h['num_comments'] or 0, 'posted': h['created_at'], 'sources': list(dict.fromkeys([h.get('url') or hn, hn])), **({'text': h['story_text']} if h.get('story_text') else {})})
    return sorted(out, key=lambda s: -s['points'])

def polled(text):
    """When a leads.md was polled (UTC): its head says the window in hours and where it starts."""
    m = re.search(r'window (\d+) h \(since ([^)]+)\)', text)
    return datetime.datetime.fromisoformat(m[2]) + datetime.timedelta(hours=int(m[1])) if m else None

def group(posts, groups):
    """Each group's count, points and links; refused unless every post is in exactly one group."""
    have = [i for g in groups.values() for i in g]
    missing, twice, unknown = sorted(set(range(len(posts))) - set(have)), sorted({i for i in have if have.count(i) > 1}), sorted(i for i in set(have) if not 0 <= i < len(posts))
    if missing or twice or unknown: raise ValueError(f'in no group: {missing}; in two: {twice}; no such post: {unknown}')
    return {k: {'posts': v, 'count': len(v), 'points': sum(posts[i]['points'] for i in v), 'sources': list(dict.fromkeys(u for i in v for u in posts[i]['sources']))} for k, v in groups.items()}

def selftest():
    p = [{'points': 2, 'sources': ['a', 'h']}, {'points': 1, 'sources': ['h2']}]
    assert group(p, {'x': [0, 1]})['x'] == {'posts': [0, 1], 'count': 2, 'points': 3, 'sources': ['a', 'h', 'h2']}
    try: group(p, {'x': [0, 0]}); raise SystemExit('a post missing and one twice was let through')
    except ValueError: pass
    assert polled('# Leads — polled 07:03, window 48 h (since 2026-12-08T01:32+00:00)').isoformat() == '2026-12-10T01:32:00+00:00'
    t = ('## Hacker News · 2 stories\n- 2913 pts · 805 comments · d · A · b\n  https://a.com/x  (also in a feed below)  · thread https://news.ycombinator.com/item?id=1  · weight 0.7\n'
         '-  108 pts ·   6 comments · d · Ask HN: B\n  https://news.ycombinator.com/item?id=2  · thread https://news.ycombinator.com/item?id=2\n## Next\n- 9 pts · 1 comments · d · no\n  x · thread https://news.ycombinator.com/item?id=3\n')
    s = stories(t)
    assert list(s) == ['1', '2'] and s['1']['title'] == 'A · b' and len(s['1']['sources']) == 2 and len(s['2']['sources']) == 1
    d = delta({'1': dict(s['1'], points=2900)}, s)
    assert d['counts'] == {'new': 1, 'stayed': 1, 'dropped': 0} and d['stayed'][0]['gained'] == 13
    print('ok')

if __name__ == '__main__':
    args = sys.argv[1:]
    if '--selftest' in args: selftest(); sys.exit()
    if '--groups' in args:
        pf, gf = args[1:3]; posts = json.load(open(pf))['posts']; g = json.load(open(gf))
        try: g = group(posts, {k: v['posts'] if isinstance(v, dict) else v for k, v in g.items()})
        except ValueError as e: sys.exit(str(e))
        Path(gf).write_text(json.dumps(g, ensure_ascii=False, indent=1))
        for k, v in sorted(g.items(), key=lambda x: -x[1]['count']): print(f"{v['count']:4} {k} ({v['points']} points)")
        sys.exit()
    root = Path(os.environ.get('WINQPEN_LEADS') or 'episodes/_briefs')
    if '--leads' in args: i = args.index('--leads'); root = Path(args[i + 1]); del args[i:i + 2]
    show = '--show' in args; out = None
    if show: args.remove('--show')
    if '--out' in args: i = args.index('--out'); out = Path(args[i + 1]); del args[i:i + 2]
    if show and not out: sys.exit('--show needs --out <posts.json>')
    days = sorted(p.parent.name for p in root.glob('????-??-??/leads.md'))
    if show:
        utc, now = datetime.timezone.utc, datetime.datetime.now(datetime.timezone.utc)
        day = args[0] if args else datetime.date.today().isoformat()
        at = lambda d: polled((root / d / 'leads.md').read_text()) if d in days else None
        until = (at(day) if day != datetime.date.today().isoformat() else None) or now      # an earlier morning ends at its poll; today ends now
        if day != datetime.date.today().isoformat() and not at(day): sys.exit(f'no poll of {day} in {root.resolve()}')
        before = [d for d in days if d < day]
        since = (at(before[-1]) if before else None) or until - datetime.timedelta(hours=24)
        new = show_hn(since, until)
        out.write_text(json.dumps({'since': since.isoformat(timespec='minutes'), 'until': until.isoformat(timespec='minutes'), 'posts': new}, ensure_ascii=False, indent=1))
        print(f"{len(new)} posts, {since:%b %d %H:%M} to {until:%b %d %H:%M} UTC; {sum(s['points'] <= 1 for s in new)} have one point")
        for i, s in enumerate(new):
            words = re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', html.unescape(s.get('text', '')))).strip()[:120]
            print(f"{i}|{s['points']}|{s['title']}|{s['sources'][0].split('//')[-1][:48]}|{words}")
        sys.exit()
    if not days: sys.exit(f'no <date>/leads.md in {root.resolve()}: give --leads DIR or set WINQPEN_LEADS')
    day = args[0] if args else days[-1]
    if day not in days: sys.exit(f'no leads for {day} (the newest is {days[-1]})')
    i = days.index(day)
    if not i: sys.exit(f'nothing before {day} to compare with')
    prev, notes = days[i - 1], []
    if (datetime.date.fromisoformat(day) - datetime.date.fromisoformat(prev)).days > 1: notes.append(f'{prev} is not the day before {day}: say so in the story')
    if day != datetime.date.today().isoformat(): notes.append(f"{day} is not today: today's research has not been polled here")
    read = lambda d: stories((root / d / 'leads.md').read_text())
    was, now = read(prev), read(day)
    if not was or not now: sys.exit(f'no Hacker News list in {prev if not was else day}/leads.md')
    head = lambda d: (root / d / 'leads.md').read_text().split('\n', 1)[0]
    print(json.dumps({'from': prev, 'to': day, 'polls': [head(prev), head(day)], 'notes': notes, **delta(was, now)}, ensure_ascii=False, indent=1))
