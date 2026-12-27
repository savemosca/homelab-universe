"""Fetches the models and materials of a place from Poly Haven, all CC0: python3 fetch.py room, into ph/ beside this file."""
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'ph'); NEEDS = json.load(open(os.path.join(HERE, sys.argv[1], 'needs.json')))

def fetch(url): return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-browser/1.0'}), timeout=60).read()
def one(job):
    kind, name = job
    files = json.loads(fetch(f'https://api.polyhaven.com/files/{name}'))
    if kind == 'm':
        g = files['gltf']['1k']['gltf']
        todo = [(g['url'], f'{name}.gltf')] + [(v['url'], k) for k, v in g['include'].items()]
    else: todo = [(files[k]['2k' if k == 'Diffuse' else '1k']['jpg']['url'], f'{k}.jpg') for k in ('Diffuse', 'nor_gl', 'Rough') if k in files]
    for url, path in todo:
        path = os.path.join(OUT, kind, name, os.path.normpath('/' + path)[1:])
        if os.path.exists(path): continue
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f: f.write(fetch(url))
with ThreadPoolExecutor(8) as pool: list(pool.map(one, [('m', m) for m in NEEDS['models']] + [('t', t) for t in NEEDS['materials']]))
