"""Turns the light that bake.py measured into pictures for a screen."""
import glob, os, sys, numpy as np
from PIL import Image
out, light = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 2.0
for k in (os.path.basename(f)[:-4] for f in glob.glob(f'{out}/*.npy')):
    a = np.maximum(np.load(f'{out}/{k}.npy').astype(np.float32), 0) * light
    a = np.clip(a * (1 + a / 9) / (1 + a) * 1.12, 0, 1)
    Image.fromarray((np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055) * 255 + .5).astype(np.uint8)).save(f'{out}/{k}.png')
