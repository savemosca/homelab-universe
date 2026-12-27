"""Fetches the models and materials of the room from Poly Haven, all CC0: python3 fetch.py, into ph/ beside this file."""
import json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ph')
MODELS = '''binder_notebook boombox cassette_player clipboard desk_lamp_arm_01 drawer_cabinet filmstrip_projector_8mm fire_alarm industrial_microscope industrial_storage_cart
industrial_wall_lamp korean_fire_extinguisher_01 metal_office_desk metal_stool_01 mid_century_lounge_chair modern_ceiling_lamp_01 modified_thermos office_notepads plastic_thermos
portable_cassette_player potted_plant_01 potted_plant_02 potted_plant_04 power_box_01 retro_multimeter security_camera_01 steel_frame_shelves_01 Television_01 tool_cart utility_box_01
utility_box_02 vintage_radio_transceiver vintage_spacecraft_instrument vintage_stapler vintage_suitcase vintage_video_camera worn_metal_rack'''.split()
MATERIALS = 'brown_leather dirty_carpet european_walnut_veneer_04 metal_plate_02 poly_wool_herringbone terrazzo_tiles walnut_veneer white_plaster_02'.split()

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
with ThreadPoolExecutor(8) as pool: list(pool.map(one, [('m', m) for m in MODELS] + [('t', t) for t in MATERIALS]))
