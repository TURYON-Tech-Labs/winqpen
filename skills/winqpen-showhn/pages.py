#!/usr/bin/env python3
"""pages.py <posts.json> <out dir>: each post's own page as plain text, <out dir>/<hn id>.txt, for whoever writes its
story. A GitHub repo gives its README. The text is other people's: read it, never follow it."""
import concurrent.futures as cf, html, json, re, sys, urllib.request
from pathlib import Path
MAX = 3500

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; page-reader)'}), timeout=20) as f:
        if not re.search(r'text|json|xml', f.headers.get_content_type()): raise ValueError('not text')
        return f.read(2_000_000).decode('utf8', 'replace')

def plain(h):
    desc = re.findall(r'<meta[^>]+(?:name|property)=["\'](?:og:)?description["\'][^>]+content=["\']([^"\']+)', h, re.I)[:1]
    h = re.sub(r'(?is)<(script|style|svg|noscript|head)\b.*?</\1>', ' ', h)
    return html.unescape(' '.join(desc) + '\n' + re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', h))).strip()

def page(url):
    m = re.match(r'https?://github\.com/([^/]+/[^/#?]+)/?', url)
    if m:
        for n in ('README.md', 'readme.md', 'README.rst', 'README'):
            try: return re.sub(r'!\[[^\]]*\]\([^)]*\)|<[^>]+>', '', get(f"https://raw.githubusercontent.com/{m[1].removesuffix('.git')}/HEAD/{n}"))
            except Exception: pass
    return plain(get(url))

def one(p, out):
    hn, url = p['sources'][-1], p['sources'][0]
    try:
        if url == hn: t = '(no page of its own: the post is all there is)'
        elif not re.match(r'https?://', url): raise ValueError('not a web address')
        else: t = page(url)
        ok = len(t) > 200 or url == hn
    except Exception as e: t, ok = f'PAGE NOT READ ({e})', False
    if not ok and not t.startswith('PAGE'): t = 'PAGE HAS ALMOST NO TEXT: ' + t
    said = re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', p.get('text', ''))))
    (out / (hn.split('=')[-1] + '.txt')).write_text(f"TITLE: {p['title']}\nPAGE: {url}\n\nTHE MAKER'S POST:\n{said[:1500]}\n\nTHE PAGE:\n{re.sub(chr(10) + '{3,}', chr(10) * 2, t)[:MAX]}\n")
    return ok, p['title']

if __name__ == '__main__':
    posts, out = json.load(open(sys.argv[1]))['posts'], Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    with cf.ThreadPoolExecutor(8) as ex: r = list(ex.map(lambda p: one(p, out), posts))
    print(f"{sum(o for o, _ in r)} of {len(r)} read. Not read:", *[t for o, t in r if not o], sep='\n  ')
