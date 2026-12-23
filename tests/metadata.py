"""Verify the deployed file names and linked graphics, offline. Requires Pillow."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
import json
import re
import sys

from PIL import Image

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
DOMAIN = 'pracowniarachunkowosci.pl'
files = {p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*') if p.is_file()}
images, sizes, errors = Counter(), {}, []
counts = Counter()


class Metadata(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}
        self.graphs = []
        self.ld = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'script':
            self.ld = a.get('type', '').lower() == 'application/ld+json'
        if tag == 'meta':
            field = a.get('property') or a.get('name', '')
            self.meta.setdefault(field.lower(), []).append(a.get('content', ''))
        if tag == 'link' and a.get('rel') == 'canonical':
            self.meta.setdefault('canonical', []).append(a['href'])

    def handle_endtag(self, tag):
        if tag == 'script':
            self.ld = False

    def handle_data(self, text):
        if self.ld:
            self.graphs.append(json.loads(text))


def resource(url, field, picture=False):
    parsed = urlsplit(url)
    if parsed.hostname and parsed.hostname != DOMAIN:
        if picture:
            assert parsed.scheme == 'https', (field, url)
        return
    if not url.startswith('https://' + DOMAIN + '/'):
        errors.append((filename, field, 'expected absolute HTTPS', url))
        return
    key = unquote(parsed.path[1:])
    if parsed.path.endswith('/'):
        key += 'index.html'
    if key not in files:
        errors.append((filename, field, key))
        return
    if not picture:
        return
    images[key] += 1
    if key not in sizes:
        with Image.open(ROOT / key) as img:
            img.load()
            assert img.format == Image.registered_extensions()[Path(key).suffix.lower()], key
            sizes[key] = img.size
    return sizes[key]


def inspect(value, field=''):
    if isinstance(value, list):
        for entry in value:
            inspect(entry, field)
    elif isinstance(value, dict):
        for k, v in value.items():
            if k == 'logo' and isinstance(v, (dict, str)):
                logo = v.get('url') if isinstance(v, dict) else v
                if logo and urlsplit(logo).hostname == DOMAIN:
                    assert logo != 'https://' + DOMAIN + '/favicon.png', filename
            inspect(v, k)
    elif isinstance(value, str):
        if field in ('image', 'logo', 'thumbnailUrl', 'contentUrl') or re.search(
                r'\.(?:png|jpe?g|webp|gif|svg|avif)(?:[?#]|$)', value, re.I):
            counts['schema images'] += 1
            resource(value, field, True)
        elif field in ('url', 'item', 'mainEntityOfPage', '@id') and value.startswith('https://' + DOMAIN + '/'):
            resource(value, field)


for filename in sorted(k for k in files if k.endswith('.html') and not k.startswith(('docs/', 'tests/', '.git/'))):
    doc = Metadata()
    doc.feed((ROOT / filename).read_text('utf8'))
    doc.close()
    counts['html'] += 1
    for field in ('og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src'):
        for url in doc.meta.get(field, []):
            counts[field] += 1
            dimensions = resource(url, field, True)
            if dimensions and field == 'og:image':
                for axis, n in zip(('width', 'height'), dimensions):
                    for declared in doc.meta.get('og:image:' + axis, []):
                        assert int(declared) == n, (filename, axis, n, declared)
                for mime in doc.meta.get('og:image:type', []):
                    assert mime == Image.MIME[Image.registered_extensions()[Path(urlsplit(url).path).suffix.lower()]]
    for field in ('canonical', 'og:url'):
        for url in doc.meta.get(field, []):
            if urlsplit(url).hostname == DOMAIN:
                resource(url, field)
    for graph in doc.graphs:
        counts['JSON-LD'] += 1
        assert isinstance(graph, (dict, list)) and graph, filename
        inspect(graph)

print(dict(counts), 'decoded', len(sizes), 'references', sum(images.values()))
for key, dim in sorted(sizes.items()):
    print(key, dim, images[key])
for error in errors:
    print('FAIL', *error)
print('problems', len(errors), 'documents', len({e[0] for e in errors}))
if errors:
    sys.exit(1)
