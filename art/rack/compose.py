"""Puts the rendered rack into the picture of the desk. See README.md.

    python compose.py RENDERS DESKS wide|tall OUT.png
"""
import numpy as np, sys
from PIL import Image, ImageFilter
S,A,view,out=sys.argv[1:]
src=Image.open(f"{A}/macintosh{'' if view=='wide' else '-tall'}.webp").convert('RGB'); W,H=src.size
im=np.asarray(src).astype(float)/255; rng=np.random.default_rng(1)
if view=='wide': # what the old rack hid, to the right of the new one: the curtain goes on down to the desk
    x0=1625; rows=np.arange(250,656); f=np.abs((rows-250)%240-120)-0; pick=(250-(120-f)).astype(int)
    fall=np.interp(rows,[250,430,655],[1,.6,.3])[:,None,None]
    im[250:656,x0:]=im[pick,x0:]*fall
    im[656:700,x0:]=im[743:699:-1,x0:]
    im[248:264,1236:x0]=im[247:231:-1,1236:x0]              # and the edge of its lid
r=Image.open(f'{S}/r_{view}.png').convert('RGBA'); a=np.asarray(r).astype(float)/255
a[...,:3]*=a[...,3:]                                   # premultiplied, so that edges stay clean
a=a.reshape(H,2,W,2,4).mean((1,3))
rgb,al=a[...,:3],a[...,3:]
hot=np.clip(rgb.max(-1,keepdims=True)-.72,0,1)*(np.ptp(rgb,axis=-1,keepdims=True)>.35)*rgb
glow=np.asarray(Image.fromarray((np.clip(hot*3,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(4))).astype(float)/255
res=im*(1-al)+rgb+glow*.35*(al>.5)
res+=rng.normal(0,.006,(H,W,1))*(al>.5)
Image.fromarray((np.clip(res,0,1)*255+.5).astype('uint8')).save(out)
