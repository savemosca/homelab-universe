"""The rack on the desk of the intro, in millimetres. See README.md.

    python rack.py wide|tall OUT.png SCALE SAMPLES

It also writes OUT.json: where the lights are that the intro switches on, for desk.json.
"""
import bpy, bmesh, json, math, sys
from mathutils import Vector
view, out, scale, samples = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
K=.01 # millimetres to units
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; col=sc.collection

def mat(name,rgb,rough=.5,metal=0,emit=0,grime=.55,bump=.08,noise=900):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; p=n['Principled BSDF']
    p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    c=(*[v**2.2 for v in rgb],1); p.inputs['Base Color'].default_value=c
    if emit:
        p.inputs['Emission Color'].default_value=c; p.inputs['Emission Strength'].default_value=emit; return m
    tc=n.new('ShaderNodeTexCoord'); big=n.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value=3; big.inputs['Detail'].default_value=8
    l.new(tc.outputs['Object'],big.inputs['Vector'])
    ao=n.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value=.05; ao.samples=6
    r=n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value=.35; r.inputs['From Max'].default_value=.95; r.inputs['To Min'].default_value=1-grime; r.inputs['To Max'].default_value=1
    l.new(ao.outputs['AO'],r.inputs['Value'])
    s=n.new('ShaderNodeMapRange'); s.inputs['From Min'].default_value=.3; s.inputs['From Max'].default_value=.7; s.inputs['To Min'].default_value=.84; s.inputs['To Max'].default_value=1.04
    l.new(big.outputs['Fac'],s.inputs['Value'])
    mu=n.new('ShaderNodeMath'); mu.operation='MULTIPLY'; l.new(r.outputs[0],mu.inputs[0]); l.new(s.outputs[0],mu.inputs[1])
    vm=n.new('ShaderNodeVectorMath'); vm.operation='SCALE'; vm.inputs[0].default_value=c[:3]; l.new(mu.outputs[0],vm.inputs['Scale']); l.new(vm.outputs[0],p.inputs['Base Color'])
    if bump:
        f=n.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value=noise/10; l.new(tc.outputs['Object'],f.inputs['Vector'])
        b=n.new('ShaderNodeBump'); b.inputs['Strength'].default_value=bump; b.inputs['Distance'].default_value=.004; l.new(f.outputs['Fac'],b.inputs['Height']); l.new(b.outputs[0],p.inputs['Normal'])
    return m
PUTTY=mat('putty',(.80,.74,.62),.55); PUTTY2=mat('putty2',(.70,.64,.53),.6); STEEL=mat('case',(.31,.29,.26),.45,.2,bump=.12,noise=1500)
DARK=mat('dark',(.25,.235,.215),.5); BLACK=mat('black',(.045,.043,.042),.55,bump=0); NICKEL=mat('nickel',(.74,.69,.60),.28,1,bump=.03)
GOLD=mat('gold',(.85,.62,.25),.3,1,bump=0); CABLE=mat('cable',(.66,.62,.55),.5,bump=0); OCHRE=mat('ochre',(.56,.30,.13),.5,bump=0)
KEY=mat('jack',(.62,.57,.48),.5); CREAM=mat('dial',(.98,.82,.52),.5,emit=.35); INK=mat('ink',(.10,.09,.08),.6,bump=0,grime=0); WHITE=mat('white',(.88,.84,.76),.6,bump=0,grime=0)
GREEN=mat('green',(.55,1,.0),emit=1.7); AMBER=mat('amber',(1,.52,.0),emit=1.0); RED=mat('red',(1,.02,.0),emit=.75); OFF=mat('off',(.20,.23,.10),.25,bump=0)

UNLIT=mat('unlit',(.26,.17,.08),.25,bump=0)
RUBY=mat('ruby',(.30,.07,.05),.25,bump=0)
lights=[]
def light(kind,color,x,z,w,h):
    """Drawn dark: the page lights it."""
    lights.append((kind,color,x,z,w,h))

def obj(bm,m,bevel=0,seg=2,smooth=False):
    me=bpy.data.meshes.new('m'); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); me.materials.append(m)
    o=bpy.data.objects.new('o',me); col.objects.link(o)
    if smooth:
        for f in me.polygons: f.use_smooth=len(f.vertices)==4
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel*K; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=.6; b.harden_normals=True
        for f in me.polygons: f.use_smooth=True
    return o
def prism(polys,y0,y1,m,bevel=0,cut=None):
    """Outlines in x,z, drawn out along y."""
    bm=bmesh.new()
    for pts in polys:
        a=[bm.verts.new((x*K,y0*K,z*K)) for x,z in pts]; b=[bm.verts.new((x*K,y1*K,z*K)) for x,z in pts]; n=len(pts)
        bm.faces.new(a); bm.faces.new(b[::-1])
        for i in range(n): bm.faces.new((a[i],b[i],b[(i+1)%n],a[(i+1)%n]))
    o=obj(bm,m)
    if cut:
        c=o.modifiers.new('c','BOOLEAN'); c.object=cut; c.operation='DIFFERENCE'; c.solver='EXACT'; cut.hide_render=True
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel*K; b.segments=2; b.limit_method='ANGLE'; b.angle_limit=.6; b.harden_normals=True
        for f in o.data.polygons: f.use_smooth=True
    return o
R=lambda x,z,w,h:[(x,z),(x+w,z),(x+w,z+h),(x,z+h)]
def box(x,z,w,h,y0,y1,m,bevel=.4,cut=None): return prism([R(x,z,w,h)],y0,y1,m,bevel,cut)
def disc(x,z,r,y0,y1,m,bevel=.3,n=40): return prism([[(x+r*math.cos(2*math.pi*i/n),z+r*math.sin(2*math.pi*i/n)) for i in range(n)]],y0,y1,m,bevel)
def text(s,x,z,size,y,m,align='LEFT'):
    c=bpy.data.curves.new('t','FONT'); c.body=s; c.size=size*K; c.align_x=align; c.extrude=.0005; c.materials.append(m); c.space_character=1.08
    o=bpy.data.objects.new('t',c); o.location=(x*K,y*K,z*K); o.rotation_euler=(math.pi/2,0,0); col.objects.link(o)
def tube(pts,r,m):
    c=bpy.data.curves.new('c','CURVE'); c.dimensions='3D'; c.bevel_depth=r*K; c.bevel_resolution=6; c.resolution_u=32; c.materials.append(m)
    s=c.splines.new('BEZIER'); s.bezier_points.add(len(pts)-1)
    for b,(p,h) in zip(s.bezier_points,pts):
        p=Vector(p)*K; h=Vector(h)*K; b.co=p; b.handle_left_type=b.handle_right_type='FREE'; b.handle_left=p-h; b.handle_right=p+h
    o=bpy.data.objects.new('c',c); col.objects.link(o)

U=44.45; W=270; F0=14; H=F0*2+5*U; DEEP=200; X0=8; PF=-3.2 # front of a panel
z_of=lambda u:F0+(u-1)*U
def screw(x,z,turn):
    disc(x,z,4.6,PF-.7,PF,NICKEL,.25); disc(x,z,3.6,PF-2.4,PF-.6,NICKEL,.9)
    a=[(math.cos(turn+k*math.pi/2),math.sin(turn+k*math.pi/2)) for k in range(4)]
    pts=[]
    for (c,s) in a:
        for l,w in((2.2,-.42),(2.2,.42)): pts.append((x+c*l-s*w,z+s*l+c*w))
        pts.append((x+.42*(c-s)*1.0,z+.42*(s+c)))
    prism([pts],PF-2.46,PF-2.0,BLACK)
def panel(u,n,m,cuts):
    z=z_of(u)+.4; h=n*U-.8; cut=prism(cuts,PF-5,14,BLACK) if cuts else None
    box(X0,z,254,h,PF,0,m,.6,cut); box(X0+20,z+2,214,h-4,13,160,BLACK,0)
    for i,x in enumerate((135-118.25,135+118.25)):
        for j,k in enumerate(((6.35,38.1) if n==1 else (6.35,n*U-6.35))): screw(x,z_of(u)+k,.5+i*1.3+j*.8+u)
def rj(x,z): # opening with the latch below, as on a real jack
    return [(x-5.9,z-3.2),(x-3.2,z-3.2),(x-3.2,z-4.8),(x-1.7,z-4.8),(x-1.7,z-6.1),(x+1.7,z-6.1),(x+1.7,z-4.8),(x+3.2,z-4.8),(x+3.2,z-3.2),(x+5.9,z-3.2),(x+5.9,z+4.2),(x-5.9,z+4.2)]
def jack(x,z,m,used):
    c=prism([rj(x,z)],PF-6,9,BLACK); box(x-7.4,z-7.6,14.8,13.6,PF-.8,12,m,.35,c)
    if not used:
        for i in range(8): box(x-3.8+i*1.02,z-1.5,.5,5.4,2.2,3,GOLD,0)
def plug(x,z,m):
    box(x-5.6,z-3,11.2,7,PF-7,4,m,.8); box(x-1.6,z-4.6,3.2,1.6,PF-6,2,m,.3)
    for i in range(4):
        r=4.3-i*.35; disc(x,z+.4,r,PF-10.2-i*2.6,PF-8.4-i*2.6,m,.5,24)
    disc(x,z+.4,2.95,PF-19,PF-6,m,.3,24)

# case: a steel sleeve, vents in the side, on rubber feet
vents=[]
bm_c=bmesh.new()
for r in range(3):
    for i in range(9):
        y=34+i*16; z=46+r*62
        bmesh.ops.create_cube(bm_c,size=1,matrix=__import__('mathutils').Matrix.Translation((0,y*K,(z+22)*K))@__import__('mathutils').Matrix.Diagonal((30*K,5*K,44*K,1)))
vc=obj(bm_c,BLACK)
box(0,0,X0-.5,H,-7,DEEP,STEEL,1.2,vc); box(W-X0+.5,0,X0-.5,H,-7,DEEP,STEEL,1.2)
box(X0-.5,H-F0+.3,W-2*X0+1,F0-.3,-7,DEEP,STEEL,1.2); box(X0-.5,0,W-2*X0+1,F0-.3,-7,DEEP,STEEL,1.2)
box(9,F0,1,5*U,16,DEEP-2,BLACK,0); box(8,F0,254,5*U,DEEP-3,DEEP,BLACK,0)
for x in(22,W-22):
    for y in(12,DEEP-20): 
        o=box(x-9,-5,18,5,y-9,y+9,BLACK,.8)
for sx in(X0-.5,W-X0-7.5+.5): box(sx,F0,8,5*U,1,3,NICKEL,0)
text('HOMELAB  NETWORK',W/2,H-F0/2-2.0,5,-7.15,PUTTY2,'CENTER')

# 5: patch panel, twelve jacks at one pitch
z=z_of(5); P=[135-88+16*i for i in range(12)]; Q=P[:8]
links={i:i for i in (0,1,2,4,5,7)}; zp=z+18.5
panel(5,1,DARK,[R(P[0]-8,zp-8,16*11+16,14.6)])
box(P[0]-8,z+28,192,8,PF-.5,PF+.1,PUTTY,.2)
for i,x in enumerate(P): jack(x,zp,KEY,i in links); text(str(i+1),x,z+30,4.6,PF-.7,INK,'CENTER')
for i in range(1,12): box(P[i]-8.12,z+28.4,.25,7.2,PF-.62,PF-.4,INK,0)
# 4: hub, eight ports and a coaxial one
z=z_of(4); zh=z+26
panel(4,1,PUTTY,[R(Q[0]-8,zh-8,16*7+16,14.6)])
lit=set(links.values())
for i,x in enumerate(Q):
    jack(x,zh,KEY,i in lit); text(str(i+1),x-2.6,z+7.4,4.2,PF-.1,INK,'CENTER')
    disc(x+2.4,z+8.9,1.6,PF-1.3,PF,OFF,.5,20)
    if i in lit: light('net','green',x+2.4,z+8.9,3.2,3.2)
text('LINK',Q[0]-19,z+7.6,3.6,PF-.1,INK)
text('10BASE-T',199,z+33,5.2,PF-.1,INK); text('8 PORT HUB',199,z+27,3.6,PF-.1,INK)
disc(194,z+13.5,7.2,PF-1.2,PF,NICKEL,.3,6); disc(194,z+13.5,5.6,PF-11,PF,NICKEL,.4); disc(194,z+13.5,4.1,PF-11.2,PF-11,BLACK,0); disc(194,z+13.5,1,PF-11.5,PF-11,GOLD,0)
for s in(-1,1): box(194+s*6-1.2,z+12.4,2.4,2.4,PF-6.5,PF-4.5,NICKEL,.3)
text('COAX',207.5,z+12.2,3.6,PF-.1,INK); disc(226,z+13.5,1.8,PF-1.4,PF,GREEN,.5,20); text('PWR',230,z+12.2,3.6,PF-.1,INK)
for (a,b) in links.items():
    m=OCHRE if a==4 else CABLE
    x0,x1=P[a],Q[b]; plug(x0,zp,m); plug(x1,zh,m); y=PF-17; sag=7+2*(a%3); mx=x0+4+(a*7%3)*1.3
    tube([((x0,y,zp+.4),(0,-13,0)),((mx,y-25-sag*.6,(zp+zh)/2-3),((x1-x0)*.25,0,-13)),((x1,y,zh+.4),(0,13,0))],2.7,m)
# 2-3: server, two bays, handles
z=z_of(2); bx=88; bays=[(bx,z+50),(bx,z+17)]
slots=[R(44+i*5,z+16,2.4,57) for i in range(8)]
panel(2,2,PUTTY,[R(x,q,101.6,25.4) for x,q in bays]+slots)
x,q=bays[0]; slot=prism([[(x+7,q+13.6),(x+38,q+13.6),(x+38,q+11.6),(x+63,q+11.6),(x+63,q+13.6),(x+94,q+13.6),(x+94,q+17.6),(x+63,q+17.6),(x+63,q+19.6),(x+38,q+19.6),(x+38,q+17.6),(x+7,q+17.6)]],PF-5,8,BLACK)
box(x+.5,q+.5,100.6,24.4,PF-1.4,11,PUTTY2,.6,slot); box(x+7,q+14.3,87,2.6,3,6,BLACK,0)
box(x+80,q+4,12,5.4,PF-4,PF,PUTTY,.6); box(x+9,q+5,5,2.6,PF-1.8,PF,OFF,.2); light('floppy','green',x+11.5,q+6.3,5,2.6); text('1.44',x+20,q+4.8,4,PF-1.5,INK)
x,q=bays[1]; box(x+.5,q+.5,100.6,24.4,PF-1.4,11,PUTTY2,.6)
box(x+7,q+7,66,13,PF-1.9,PF,DARK,.5); box(x+9,q+12.7,62,.6,PF-2.1,PF,BLACK,0)
box(x+80,q+4,12,5.4,PF-4,PF,PUTTY,.6); box(x+80,q+15,5,2.6,PF-1.8,PF,UNLIT,.2); light('disk','amber',x+82.5,q+16.3,5,2.6)
box(bx,z+78,42,7,PF-.6,PF,BLACK,.3); text('SERVER 01',bx+21,z+79.7,5,PF-.7,WHITE,'CENTER')
for hx in(34,236):
    tube([((hx,PF,z+16),(0,-9,0)),((hx,PF-22,z+24),(0,-1,7)),((hx,PF-22,z+65),(0,1,7)),((hx,PF,z+73),(0,9,0))],3.2,NICKEL)
    for k in(16,73): disc(hx,z+k,5.4,PF-1.6,PF,NICKEL,.5)
disc(212,z+66,7.4,PF-1.5,PF,NICKEL,.5); disc(212,z+66,5.6,PF-2.6,PF,NICKEL,.4); box(211.3,z+62.5,1.4,7,PF-2.8,PF-2.4,BLACK,0)
for i,(m,t) in enumerate(((GREEN,'POWER'),(AMBER,'DISK'))):
    disc(204,z+50-i*8,1.8,PF-1.5,PF,m if t=='POWER' else UNLIT,.6,20); text(t,209,z+48.6-i*8,3.6,PF-.1,INK)
box(203,z+15,19,20,PF-.9,PF,BLACK,.6); box(205,z+17,15,16,PF-3,PF,PUTTY2,.8); box(211.9,z+27,1.2,4,PF-3.15,PF-2.8,INK,0)
disc(212.5,z+21.5,1.7,PF-3.1,PF-2.8,INK,0); disc(212.5,z+21.5,1.1,PF-3.2,PF-2.8,PUTTY2,0)
light('disk','amber',204,z+42,3.6,3.6)
# 1: mains, with a needle
z=z_of(1)
panel(1,1,DARK,[])
box(33,z+4.5,50,35.5,PF-2.6,PF,BLACK,1); box(36,z+13,44,24.5,PF-2.9,PF-2.2,CREAM,.3)
cx,cz=58,z+14
for i in range(11):
    a=math.radians(145-i*11); l=3.4 if i%5==0 else 2
    c,s=math.cos(a),math.sin(a); r=18; w=.3; prism([[(cx+c*r-s*w,cz+s*r+c*w),(cx+c*r+s*w,cz+s*r-c*w),(cx+c*(r+l)+s*w,cz+s*(r+l)-c*w),(cx+c*(r+l)-s*w,cz+s*(r+l)+c*w)]],PF-3.05,PF-2.8,INK)
light('needle','ink',cx,cz+10,.7,20) # it moves, so the page draws it, upright; its lower end is the pivot
text('VOLTS',cx,z+18.5,3.8,PF-3.05,INK,'CENTER'); disc(cx,z+8.8,2.2,PF-3.4,PF-2,NICKEL,.3)
for i,(t,m) in enumerate((('LINE','red'),('LOAD','amber'),('BATT','amber'))):
    x=98+i*17; disc(x,z+25,4.8,PF-1.4,PF,NICKEL,.4); disc(x,z+25,3.5,PF-4,PF-1,RUBY if m=='red' else UNLIT,1.4); light(t.lower(),m,x,z+25,6.4,6.4); text(t,x,z+11.5,3.8,PF-.1,WHITE,'CENTER')
box(150,z+9,17,27,PF-1,PF,BLACK,.7); box(152.5,z+11.5,12,11,PF-2,PF,BLACK,.6); box(152.5,z+22.5,12,11,PF-4,PF,RED,.8)
disc(184,z+22,8,PF-2,PF,BLACK,.5); disc(184,z+22,6.2,PF-9,PF,BLACK,.8); box(180,z+21.4,8,1.2,PF-9.2,PF-8.8,DARK,0); text('FUSE 5A',184,z+6.5,3.8,PF-.1,WHITE,'CENTER')
g=[R(203+i*5,z+9,2.4,27) for i in range(6)]
for p in g: prism([p],PF-.15,PF,BLACK)

# camera: the picture has one vanishing point, and stands upright
C=dict(wide=dict(w=1671,h=941,s=1.71,left=1180,base=697,vx=800,vy=413,b=(1090,235,1671,730)), tall=dict(w=1024,h=1536,s=1.60,left=800,base=955,vx=512,vy=618,b=(715,520,1024,990)))[view]
D=1000; big=max(C['w'],C['h']); s=C['s']
cd=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',cd); col.objects.link(cam); sc.camera=cam
cam.location=((C['vx']-C['left'])/s*K,-D*K,((C['base']-C['vy'])/s-5)*K); cam.rotation_euler=(math.pi/2,0,0)
cd.lens=s*D*36/big; cd.shift_x=(C['w']/2-C['vx'])/big; cd.shift_y=-(C['h']/2-C['vy'])/big; cd.clip_end=1000
# where the page puts each light, in parts of the picture
k=s*D/(D+PF-1.5); cx=(C['vx']-C['left'])/s; cz=(C['base']-C['vy'])/s-5
spots=[dict(kind=t,color=c,x=round((C['vx']+(x-cx)*k)/C['w'],5),y=round((C['vy']-(z-cz)*k)/C['h'],5),w=round(w*k/C['w'],5),h=round(h*k/C['h'],5)) for t,c,x,z,w,h in lights]
json.dump([p for p in spots if p['x']<1],open(out.rsplit('.',1)[0]+'.json','w'))
# the desk takes the shadow only
bm=bmesh.new(); bmesh.ops.create_grid(bm,x_segments=1,y_segments=1,size=30); fl=obj(bm,mat('desk',(.33,.19,.11),.5)); fl.location.z=-5*K; fl.is_shadow_catcher=True
def area(p,at,size,power,rgb):
    d=bpy.data.lights.new('l','AREA'); d.size=size*K; d.energy=power; d.color=rgb; o=bpy.data.objects.new('l',d); col.objects.link(o); o.location=Vector(p)*K
    o.rotation_euler=(Vector(at)*K-o.location).to_track_quat('-Z','Y').to_euler()
area((-560,-420,400),(120,0,120),110,720,(1,.62,.30))       # the lamp
area((60,-1100,500),(135,0,120),800,250,(1,.66,.38))          # the room
area((-420,520,520),(0,100,200),420,130,(.10,.35,1))         # the window
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.012,.010,.012,1)
sc.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
for d in p.devices: d.use=d.type=='METAL'
sc.cycles.device='GPU'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.max_bounces=6
r=sc.render; r.resolution_x=C['w']; r.resolution_y=C['h']; r.resolution_percentage=100*scale; r.film_transparent=True
b=C['b']; r.use_border=True; r.border_min_x=b[0]/C['w']; r.border_max_x=b[2]/C['w']; r.border_min_y=1-b[3]/C['h']; r.border_max_y=1-b[1]/C['h']
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
r.image_settings.file_format='PNG'; r.image_settings.color_mode='RGBA'; r.image_settings.color_depth='16'; r.filepath=out; bpy.ops.render.render(write_still=True)
