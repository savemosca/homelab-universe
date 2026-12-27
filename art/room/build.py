"""Builds the control room out of CC0 models of Poly Haven (polyhaven.com). Blender axes: z up, y ahead, the middle of the room at 0, the platform at z 0."""
import bpy, bmesh, math, random, os, sys
from mathutils import Vector, Matrix, Euler
HERE=os.path.dirname(os.path.abspath(__file__)); PH=os.environ.get('PH',os.path.join(HERE,'ph'))
random.seed(7); pi=math.pi
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
R=7.2; N=16; PIT=-.5; WALLS=4.8; GAL=3.15; DEEP=1.25; SILL=.65; HEAD=4.0; DOME=6.1; PLAT=3.0
SIDE=2*R*math.tan(pi/N); CORNER=R/math.cos(pi/N)

# ---------- materials
def nodes(name): m=bpy.data.materials.new(name); m.use_nodes=True; return m,m.node_tree,m.node_tree.nodes['Principled BSDF']
def plain(name,c,rough=.5,metal=0,emit=0):
    m,t,b=nodes(name); c=(*[((x/255)/12.92 if x/255<=.04045 else ((x/255+.055)/1.055)**2.4) for x in bytes.fromhex(c)],1)
    b.inputs['Base Color'].default_value=c; b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=c; b.inputs['Emission Strength'].default_value=emit
    if not emit:
        # Nothing real is one even colour.
        n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=3; n.inputs['Detail'].default_value=8; g=t.nodes.new('ShaderNodeTexCoord'); t.links.new(g.outputs['Object'],n.inputs['Vector'])
        mix=t.nodes.new('ShaderNodeMix'); mix.data_type='RGBA'; mix.blend_type='MULTIPLY'; mix.inputs['Factor'].default_value=.35; mix.inputs['A'].default_value=c; t.links.new(n.outputs['Color'],mix.inputs['B'])
        r=t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[0].color=(.55,.52,.48,1); r.color_ramp.elements[1].position=.62; t.links.new(n.outputs['Fac'],r.inputs['Fac']); t.links.new(r.outputs['Color'],mix.inputs['B']); t.links.new(mix.outputs['Result'],b.inputs['Base Color'])
    return m
def cloth(name,tex,scale=1,tint=None,rough=None,bump=1):
    m,t,b=nodes(name); d=f'{PH}/t/{tex}'
    co=t.nodes.new('ShaderNodeTexCoord'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(scale,)*3; t.links.new(co.outputs['Object'],mp.inputs['Vector'])
    def img(f,srgb):
        i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(f'{d}/{f}.jpg'); i.projection='BOX'; i.projection_blend=.2
        if not srgb: i.image.colorspace_settings.name='Non-Color'
        t.links.new(mp.outputs['Vector'],i.inputs['Vector']); return i.outputs['Color']
    c=img('Diffuse',1)
    if tint:
        mix=t.nodes.new('ShaderNodeMix'); mix.data_type='RGBA'; mix.blend_type='MULTIPLY'; mix.inputs['Factor'].default_value=1; mix.inputs['B'].default_value=(*tint,1); t.links.new(c,mix.inputs['A']); c=mix.outputs['Result']
    t.links.new(c,b.inputs['Base Color'])
    if rough is None and os.path.exists(f'{d}/Rough.jpg'): t.links.new(img('Rough',0),b.inputs['Roughness'])
    else: b.inputs['Roughness'].default_value=rough or .7
    if os.path.exists(f'{d}/nor_gl.jpg'):
        bp=t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.25*bump; bp.inputs['Distance'].default_value=.01; t.links.new(c,bp.inputs['Height']); t.links.new(bp.outputs['Normal'],b.inputs['Normal'])
    return m
WOOD=cloth('wood','walnut_veneer',.8,(1.25,.95,.8),.42); WOOD2=cloth('wood2','european_walnut_veneer_04',.8,(1.15,.92,.8),.45)
CARPET=cloth('carpet','dirty_carpet',.9,(.62,.3,.14),.95); CARPET2=cloth('carpet2','dirty_carpet',.9,(.2,.17,.15),.95)
TERRAZZO=cloth('terrazzo','terrazzo_tiles',.55,(.62,.57,.5),.3); PLASTER=cloth('plaster','white_plaster_02',2.2,(.95,.9,.81),.8,.5)
WOOL=cloth('wool','poly_wool_herringbone',2.2,(1.6,.62,.2),.95); LEATHER=cloth('leather','brown_leather',1.6,(2.6,.95,.35),.45); STEEL=cloth('steel','metal_plate_02',.8,(.55,.54,.5),.45)
CREAM=plain('cream','d9cdb4',.38); WHITE=plain('white','e6dfcf',.3); DARK=plain('dark','26221f',.5); BLACK=plain('black','0f0e0d',.35); ORANGE=plain('orange','c9591a',.35); OCHRE=plain('ochre','b98a2e',.45); TEAL=plain('teal','2f5a58',.45); GREY=plain('grey','6e7069',.45); CHROME=plain('chrome','c4c0b8',.22,1); BRASS=plain('brass','b08a4a',.3,1)
LAMP=plain('lamp','ffd9a0',.5,0,5); PANEL=plain('panel','ffe3b8',.5,0,2.6); AMBER=plain('amber','ff9a2e',.5,0,2.2)

# ---------- shapes
SETS={'near':[],'hall':[],'props':[],'table':[]}
def done(ob,mat,to,bevel=0,smooth=False):
    ob.data.materials.append(mat); SETS[to].append(ob)
    if bevel: m=ob.modifiers.new('b','BEVEL'); m.width=bevel; m.segments=2 if to in('table','near') else 1; m.limit_method='ANGLE'
    if smooth: ob.data.shade_smooth()
    return ob
def mesh(bm,name='o'):
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new(name,me); S.collection.objects.link(ob); return ob
def at(a,far,z,x=0): return Matrix.Translation((-math.sin(a)*far+math.cos(a)*x, math.cos(a)*far+math.sin(a)*x, z))@Matrix.Rotation(a,4,'Z')   # local -y looks at the middle
def box(size,mat,M,to='hall',bevel=.006,tilt=0):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=size,verts=bm.verts); ob=mesh(bm); ob.matrix_world=M@Matrix.Rotation(tilt,4,'X'); return done(ob,mat,to,min(bevel,min(size)*.3) if to in('table','near') or sorted(size)[1]>.06 else 0)
def grid(w,h,mat,M,to='hall',cut=1):
    bm=bmesh.new(); bmesh.ops.create_grid(bm,x_segments=max(1,cut),y_segments=max(1,cut),size=.5); bmesh.ops.scale(bm,vec=(w,h,1),verts=bm.verts); ob=mesh(bm); ob.matrix_world=M@Matrix.Rotation(pi/2,4,'X'); return done(ob,mat,to)
def tube(r,h,mat,M,to='hall',seg=32,r2=None,bevel=.004,flat=False):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=h); ob=mesh(bm); ob.matrix_world=M@(Matrix.Rotation(pi/2,4,'X') if flat else Matrix()); return done(ob,mat,to,bevel)
def lathe(pts,mat,to='hall',z=0,seg=96,a0=0,a1=2*pi,smooth=True):
    bm=bmesh.new(); full=abs(a1-a0-2*pi)<1e-6; n=seg if full else seg+1; rows=[[bm.verts.new((math.sin(a0+(a1-a0)*i/seg)*r,-math.cos(a0+(a1-a0)*i/seg)*r,z+y)) for i in range(n)] for r,y in pts]
    for a,b in zip(rows,rows[1:]):
        for i in range(seg): j=(i+1)%n; bm.faces.new((a[i],a[j],b[j],b[i]))
    ob=mesh(bm); done(ob,mat,to)
    if smooth: ob.data.shade_smooth()
    return ob
def torus(r,t,mat,M=Matrix(),to='hall',seg=96,sides=10):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=t,major_segments=seg,minor_segments=sides); ob=bpy.context.object; ob.matrix_world=M; return done(ob,mat,to,0,True)

# ---------- models
LIB={}
def model(name,M,to='props',scale=1,only=None,skip=(),tris=None):
    key=(name,only,tris)
    if key not in LIB:
        before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{name}/{name}.gltf'); new=[o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update()
        ms=[o for o in new if o.type=='MESH' and (not only or any(o.name.startswith(k) for k in only)) and not any(s in o.name for s in skip)]
        bm=bmesh.new(); mats=[]
        for o in ms:
            t=o.data.copy(); t.transform(o.matrix_world); base=len(mats); mats+=list(o.data.materials); f0=len(bm.faces); bm.from_mesh(t); bm.faces.ensure_lookup_table()
            for f in bm.faces[f0:]: f.material_index+=base
        me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        for m in mats: me.materials.append(m)
        for o in new: bpy.data.objects.remove(o)
        n=sum(len(p.vertices)-2 for p in me.polygons)
        if tris and n>tris:
            o=bpy.data.objects.new('t',me); S.collection.objects.link(o); d=o.modifiers.new('d','DECIMATE'); d.ratio=tris/n; dg=bpy.context.evaluated_depsgraph_get(); me2=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); me=me2
        LIB[key]=me
    ob=bpy.data.objects.new(name,LIB[key]); S.collection.objects.link(ob); ob.matrix_world=M@Matrix.Scale(scale,4); SETS[to].append(ob); return ob
def lay(M,x=0,y=0,z=0,turn=0): return M@Matrix.Translation((x,y,z))@Matrix.Rotation(turn,4,'Z')
def light(kind,loc,power,color=(1,.78,.52),size=.3,to=None,spot=None):
    l=bpy.data.lights.new('l',kind); l.energy=power; l.color=color
    if kind=='AREA': l.size=size
    elif kind!='SUN': l.shadow_soft_size=size
    if spot: l.spot_size=spot; l.spot_blend=.6
    o=bpy.data.objects.new('l',l); S.collection.objects.link(o); o.location=loc
    if to is not None: o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    return o

# ---------- floors
lathe([(PLAT,0),(.01,0)],CARPET,'near',seg=64); lathe([(PLAT+.02,PIT),(PLAT+.02,-.06)],WOOD,'near',seg=96); torus(PLAT,.035,BRASS,Matrix.Translation((0,0,-.02)),'near')
for r in (1.36,1.5): lathe([(r+.05,.003),(r,.003)],plain('ring%s'%r,'d98a3a',.9),'near')
for z,r in((.0,2.82),): lathe([(r+.03,z+.003),(r,z+.003)],CREAM,'near')
lathe([(CORNER+.1,PIT),(PLAT,PIT)],TERRAZZO,'hall',seg=64)
for r in (5.75,5.9): lathe([(r+.06,PIT+.003),(r,PIT+.003)],ORANGE,'hall')
for i,(y,z) in enumerate(((3.2,-.17),(3.5,-.34))): box((1.6,.34,.06),WOOD,at(pi,y,z),'near')
# a rail, open ahead and at the steps
M0=60
for i in range(M0):
    a=(i+.5)/M0*2*pi; away=abs(math.atan2(math.sin(a),math.cos(a)))
    if away<1.05 or away>2.86: continue
    L=2*pi*2.86/M0*1.03
    box((L,.07,.045),WOOD,at(a,2.86,.95),'near',.015); 
    for z in (.32,.62): box((L,.016,.016),BRASS,at(a,2.86,z),'near',.004)
    if i%3==0: tube(.018,.94,BRASS,at(a,2.86,.47),'near',12)

# ---------- shell
DARKWALL=plain('wallback','2a201a',.8)
for i in range(N):
    a=i/N*2*pi; off=min(i,N-i); hand=1 if i<=N//2 else -1
    if off<=2:
        grid(SIDE,SILL-PIT,PLASTER,at(a,R,(SILL+PIT)/2)); grid(SIDE,WALLS-HEAD,PLASTER,at(a,R,(WALLS+HEAD)/2))
        box((SIDE,.62,.09),WOOD,at(a,R-.3,SILL)); box((SIDE,.05,.05),ORANGE,at(a,R-.6,SILL-.09)); box((SIDE,.35,.14),CREAM,at(a,R-.16,HEAD)); box((SIDE,.03,.05),PANEL,at(a,R-.3,HEAD-.08))
        for x in(-SIDE/6,SIDE/6): box((.05,.1,HEAD-SILL),CREAM,at(a,R-.04,(HEAD+SILL)/2,x))
        box((SIDE,.1,.05),CREAM,at(a,R-.04,2.9))
        # instruments under the sill
        box((SIDE*.92,.32,.72),GREY,at(a,R-.2,SILL-.5),'hall',.02)
        for k in range(5): model('vintage_spacecraft_instrument',at(a,R-.42,SILL-.5,(k-2)*.48),'hall',1.08,tris=1300)
        for x in(-1,1): box((.03,.02,.7),CHROME,at(a,R-.37,SILL-.5,x*SIDE*.455))
    else:
        grid(SIDE,WALLS-PIT,DARKWALL,at(a,R,(WALLS+PIT)/2))
        lo,hi=PIT+.12,2.5
        # slats of walnut with a gap between
        n=26
        for k in range(n): box((SIDE/n-.018,.035,hi-lo),WOOD if (k*7+i)%3 else WOOD2,at(a,R-.03,(lo+hi)/2,(k-(n-1)/2)*SIDE/n),'hall',.004)
        box((SIDE,.06,.14),DARK,at(a,R-.04,PIT+.07)); box((SIDE,.07,.1),ORANGE,at(a,R-.05,2.56)); grid(SIDE,GAL-2.6,PLASTER,at(a,R-.02,(GAL+2.6)/2))
        # the light that washes down the wall
        box((SIDE*.96,.05,.035),PANEL,at(a,R-.42,GAL-.09)); box((SIDE,.03,.16),CREAM,at(a,R-.47,GAL-.12))
        # the gallery
        near=(R-DEEP)/R; box((SIDE*(1+near)/2+.02,DEEP,.07),WOOD2,at(a,R-DEEP/2,GAL)); box((SIDE*near+.02,.08,.3),CREAM,at(a,R-DEEP,GAL-.02),'hall',.02); box((SIDE*near,.03,.05),ORANGE,at(a,R-DEEP-.05,GAL-.02))
        box((SIDE*near,.06,.045),WOOD,at(a,R-DEEP,GAL+1.0),'hall',.012)
        for z in(.35,.65): box((SIDE*near,.014,.014),BRASS,at(a,R-DEEP,GAL+z))
        for k in range(5): box((.02,.02,.95),BRASS,at(a,R-DEEP,GAL+.5,(k-2)*SIDE*near/4.02))
        # acoustic panels in wool on the wall up there
        for x in(-1,0,1): box((SIDE*.3,.07,1.15),WOOL if (i+x)%2 else CREAM,at(a,R-.05,GAL+.95,x*SIDE*.325),'hall',.03)
    rib=a+pi/N
    box((.26,.34,WALLS-PIT),CREAM,at(rib,CORNER-.1,(WALLS+PIT)/2),'hall',.03); box((.07,.03,WALLS-PIT-.2),WOOD,at(rib,CORNER-.28,(WALLS+PIT)/2))
    # beams of the dome
    p,q=Vector((CORNER-.15,0,WALLS)),Vector((2.3,0,DOME)); mid=(p+q)/2; L=(q-p).length; an=math.atan2(q.z-p.z,p.x-q.x)
    ob=box((.18,L,.26),CREAM,at(rib,mid.x,mid.z)@Matrix.Rotation(-an,4,'X'),'hall',.03)
lathe([(2.2,DOME+.12),(4.6,DOME-.42+.05),(CORNER+.12,WALLS-.06)],PLASTER,'hall',seg=64)
for t in(.3,.62):   # panels of the ceiling
    r0=CORNER+(2.2-CORNER)*t; z0=WALLS+(DOME-WALLS)*t; lathe([(r0+.1,z0-.13),(r0+.1,z0-.2),(r0-.1,z0-.16),(r0-.1,z0-.08)],CREAM,'hall',seg=64)
lathe([(2.2,DOME+.6),(2.2,DOME-.05),(2.5,DOME-.12)],CREAM,'hall'); torus(2.28,.05,LAMP,Matrix.Translation((0,0,DOME-.12)))
for r,z in((1.45,4.35),(1.05,4.65),(.65,4.95)): torus(r,.05,CREAM,Matrix.Translation((0,0,z+.04))); torus(r,.03,LAMP,Matrix.Translation((0,0,z-.01)))
for k in range(3):
    b=k/3*2*pi
    for r,z in((1.45,4.35),(1.05,4.65),(.65,4.95)): tube(.006,DOME+.3-z,CHROME,Matrix.Translation((math.sin(b)*r,math.cos(b)*r,(DOME+.3+z)/2)),'hall',8,bevel=0)

# ---------- along the walls
def console(a,x=0):
    """A cabinet with a sloping top full of keys."""
    box((SIDE*.9,.55,.82),GREY,at(a,R-.36,PIT+.41,x),'hall',.02); box((SIDE*.92,.78,.05),CREAM,at(a,R-.44,PIT+.9,x),'hall',.012,.2)
    for k in range(4): box((SIDE*.2,.02,.6),CREAM,at(a,R-.645,PIT+.42,(k-1.5)*SIDE*.215),'hall',.01); box((.16,.025,.02),CHROME,at(a,R-.665,PIT+.62,(k-1.5)*SIDE*.215))
    for r in range(4):
        for c in range(20): 
            if (c*5+r*3+int(a*9))%11==0: continue
            box((.075,.05,.03),[CREAM,ORANGE,BLACK,OCHRE,CREAM,TEAL,GREY,CREAM][(c*3+r*5+c//4)%8],at(a,R-.2-r*.115,PIT+.985-r*.0235,(c-9.5)*.122+(c//5-1.5)*.03),'hall',.007,.2)
for i in range(N):
    a=i/N*2*pi; off=min(i,N-i); s=1 if i<8 else -1
    if off==3:
        console(a)
        tube(1.08,.16,CREAM,at(a,R-.1,2.0-.1),'hall',72,1.0,.02,True)
        ob=tube(.98,.03,BLACK,at(a,R-.19,1.9),'hall',72,None,.004,True)
        torus(1.0,.022,BRASS,at(a,R-.2,1.9)@Matrix.Rotation(pi/2,4,'X'))
        for k in range(60): box((.008,.006,.05 if k%5==0 else .025),CREAM,at(a,R-.207,1.9)@Matrix.Rotation(k/60*2*pi,4,'Y')@Matrix.Translation((0,0,.93)),'hall',0)
    if off==4:
        for x in(-.92,0,.92):
            box((.88,.72,2.3),CREAM,at(a,R-.4,PIT+1.15,x),'hall',.025); box((.76,.03,1.36),BLACK,at(a,R-.765,PIT+1.42,x),'hall',.012); box((.76,.05,.12),ORANGE,at(a,R-.765,PIT+.62,x),'hall',.01)
            for y in(1.75,1.1): tube(.3,.012,DARK,at(a,R-.785,PIT+y,x),'hall',48,None,.003,True)
            box((.16,.05,.14),CHROME,at(a,R-.79,PIT+1.42,x)); 
            for k in(-1,1): tube(.03,.05,CHROME,at(a,R-.8,PIT+1.42,x+k*.17),'hall',20,None,.004,True)
            for k in range(7): box((.075,.03,.05),[CREAM,OCHRE,ORANGE,BLACK][k%4],at(a,R-.775,PIT+.46,x+(k-3)*.1),'hall',.008)
            for k in range(6): box((.62,.012,.014),BLACK,at(a,R-.765,PIT+.14+k*.035,x),'hall',.003)
    if off in(5,6):
        console(a)
        box((SIDE*.94,.3,1.62),GREY,at(a,R-.17,PIT+1.98),'hall',.02)
        for r in range(5):
            for c in range(5):
                M=at(a,R-.36,PIT+1.36+r*.315,(c-2)*.5)
                if (r*5+c+i)%7==3:
                    box((.44,.04,.28),CREAM,at(a,R-.33,PIT+1.36+r*.315,(c-2)*.5),'hall',.008)
                    for p in range(4):
                        for q in range(3): box((.07,.03,.055),[ORANGE,CREAM,BLACK,OCHRE,TEAL][(p*2+q+r)%5],at(a,R-.36,PIT+1.36+r*.315+(q-1)*.08,(c-2)*.5+(p-1.5)*.095),'hall',.008)
                else: model('vintage_spacecraft_instrument',M,'hall',1.1,tris=1300)
        for x in(-1,1): box((.03,.03,1.6),CHROME,at(a,R-.335,PIT+1.98,x*SIDE*.455))
        if off==5 and s<0: pass
    if off==7:
        model('drawer_cabinet' if s>0 else 'worn_metal_rack',at(a,R-.36,PIT,-.55),'props',1,tris=9000)
        model('utility_box_02' if s>0 else 'utility_box_01',at(a,R-.36,PIT,.55),'props',1.25)
        model('power_box_01',at(a,R-.22,PIT+2.0,.55),'props',1,tris=7000)
        if s<0:
            for k,z in enumerate((.42,.86,1.3)): model('binder_notebook',at(a,R-.36,PIT+z+.03,-.75+k*.12),'props',1,('binder_notebook_closed',),tris=900); model(['vintage_suitcase','boombox','filmstrip_projector_8mm'][k],at(a,R-.36,PIT+z,-.45),'props',.8,('vintage_suitcase_01',) if k==0 else None,tris=6000)
    if off==8:
        box((2.5,.2,2.9),CREAM,at(a,R-.1,PIT+1.45),'hall',.05); box((2.1,.14,2.6),DARK,at(a,R-.17,PIT+1.3),'hall',.04)
        for x in(-.5,.5):
            box((.97,.08,2.45),ORANGE,at(a,R-.24,PIT+1.24,x),'hall',.02); tube(.24,.1,CREAM,at(a,R-.26,PIT+1.65,x),'hall',40,None,.02,True); tube(.18,.12,BLACK,at(a,R-.26,PIT+1.65,x),'hall',40,None,.01,True); box((.05,.05,.5),CHROME,at(a,R-.31,PIT+1.05,x*.22),'hall',.015)
        model('fire_alarm',at(a,R-.02,PIT+1.5,1.42),'props',1.3); model('korean_fire_extinguisher_01',at(a,R-.3,PIT,1.5),'props',1,tris=4000); model('industrial_wall_lamp',at(a,R-.1,PIT+2.8+.2,0),'props',.01)
        model('security_camera_01',at(a,R-.45,GAL-.45,1.2),'props',1,tris=3000)
# the name over the window, and two clocks: the hour of the map and that of the world
box((2.5,.1,.5),CREAM,at(0,R-.06,4.42),'hall',.03); box((2.36,.04,.38),BLACK,at(0,R-.12,4.42),'hall',.006)
CLOCKS=[-2*pi/N,2*pi/N]
for a in CLOCKS: tube(.33,.1,ORANGE,at(a,R-.05,4.42),'hall',56,.3,.015,True); tube(.285,.02,WHITE,at(a,R-.105,4.42),'hall',56,None,.002,True); [box((.012 if k%3 else .024,.006,.05),BLACK,at(a,R-.117,4.42)@Matrix.Rotation(k/12*2*pi,4,'Y')@Matrix.Translation((0,0,.235)),'hall',0) for k in range(12)]
# plants and carts
for a,f in((1.27,5.6),(-2.6,5.9),(2.62,5.9)): model('potted_plant_02',at(a,f,PIT),'props',1.35,tris=9000)
model('potted_plant_01',at(-1.02,6.2,PIT),'props',1.15,tris=11000)
model('tool_cart',at(2.2,4.7,PIT)@Matrix.Rotation(.5,4,'Z'),'props',1,tris=9000); model('filmstrip_projector_8mm',at(2.2,4.7,PIT+.93)@Matrix.Rotation(-.4,4,'Z'),'props',1,tris=9000)
model('industrial_storage_cart',at(-2.25,4.8,PIT)@Matrix.Rotation(-.4,4,'Z'),'props',.8,tris=6000); model('industrial_microscope',at(-2.25,4.8,PIT+1.1),'props',1,tris=6000)

# ---------- desks in the hall. The screens are drawn by the app
DESKS=[.27,-.27,.72,-.72,1.17,-1.17,1.62,-1.62]; SCREENS=[]
extra=[('vintage_radio_transceiver',.55,1),('retro_multimeter',.55,1.1),('boombox',.55,.8),('vintage_video_camera',.5,1.5),('cassette_player',.5,1),('vintage_radio_transceiver',.55,1),('industrial_microscope',.55,.9),('portable_cassette_player',.5,1.1)]
for i,a in enumerate(DESKS):
    D=at(a,5.0,PIT); model('metal_office_desk',D@Matrix.Rotation(pi,4,'Z'),'props',.92,tris=3200); top=.728
    tv='Television_01'; T=lay(D,-.12,.12,top,0); model(tv,T,'props',1.12); SCREENS.append(T@Matrix.Scale(1.12,4)@Matrix.Translation((-.066,-.196,.26))); box((.128,.006,.034),DARK,T@Matrix.Scale(1.12,4)@Matrix.Translation((.212,-.19,.415)),'props',.002)
    n,x,k=extra[i]; model(n,lay(D,x+.05,.1,top,-.25),'props',k,tris=7000)
    if n=='cassette_player' or n=='portable_cassette_player': SETS['props'][-1].matrix_world=lay(D,x,.0,top+.01)@Matrix.Rotation(-pi/2,4,'X')@Matrix.Scale(k,4)
    model('desk_lamp_arm_01',lay(D,-.72,.25,top+.09,2.2+(.5 if i%2 else 0)),'props',.8,tris=6000)
    # keys before the screen
    box((.62,.24,.05),CREAM,lay(D,-.12,-.26,top+.03),'props',.012,.08)
    for r in range(4):
        for c in range(12): box((.036,.036,.022),ORANGE if (c+r*5)%13==0 else BLACK if c>8 else WHITE,lay(D,-.12+(c-5.5)*.046,-.19-r*.047,top+.066-r*.004),'props',.005)
    model('binder_notebook',lay(D,.42,-.22,top,.3+i),'props',1,('binder_notebook_closed',) if i%2 else ('binder_notebook',),('closed',) if not i%2 else (),2500)
    model('office_notepads',lay(D,-.55,-.2,top+.002,.3*i),'props',1,('office_notepads_a4_stack',)); 
    if i%2: model('clipboard',lay(D,.72,-.18,top,-.4),'props',1,tris=1500)
    if i%3!=1: model('plastic_thermos' if i%2 else 'modified_thermos',lay(D,.2,.28,top,i),'props',1,tris=2500)
    else: model('potted_plant_04',lay(D,.2,.27,top,i),'props',1,tris=5000)
    if i in(0,5): model('vintage_stapler',lay(D,.62,-.3,top+.01,.8),'props',1,('vintage_stapler_base','vintage_stapler_top'),tris=1200)
    model('mid_century_lounge_chair',lay(D,-.1+.12*math.sin(i*3),-.95,0,pi+.35*math.sin(i*2.3)),'props',.86,tris=4200)
# seats at the table
for a in(1.2,2.02,-1.2,-2.02): model('mid_century_lounge_chair',at(a,2.02,0),'near',.9,tris=6148)
model('potted_plant_02',at(2.72,2.45,0),'near',.8,tris=12000)
# gallery
for i in range(3,14):
    a=i/N*2*pi
    if i%2: model('steel_frame_shelves_01',at(a,R-.45,GAL+.03,.6),'props',.082); [model('binder_notebook',at(a,R-.45,GAL+.07+z*.425,.35+k*.17),'props',1.1,('binder_notebook_closed',),tris=900) for z in range(0)]
    else: model('utility_box_01',at(a,R-.35,GAL+.03,-.7),'props',1)
    model('mid_century_lounge_chair' if i%3==0 else 'metal_stool_01',at(a,R-.7,GAL+.03,-.1),'props',.85,tris=2500)
# what fills the shelves: files in rows, some of them leaning
def files_(M,w,seed):
    q=random.Random(seed); x=-w/2
    while x<w/2-.05:
        t=q.choice((.035,.05,.06,.075)); h=q.uniform(.22,.31)
        if q.random()<.13: x+=q.uniform(.08,.2); continue
        box((t-.004,.2,h),q.choice((CREAM,ORANGE,OCHRE,TEAL,DARK,CREAM,GREY)),lay(M,x+t/2,0,h/2),'props',0); box((t*.6,.004,.07),WHITE,lay(M,x+t/2,-.102,h*.62),'props',0); x+=t
for i in range(3,14):
    if i%2:
        for z in range(4): files_(at(i/N*2*pi,R-.45,GAL+.045+z*.425,.6),.76,i*9+z)
a=7/N*2*pi
for k,z in enumerate((1.34,1.62)): files_(at(-a,R-.36,PIT+z+.02,-.55),.9,k)
# air ducts under the dome
for a0 in(-1,1):
    for k in range(7):
        a=a0*(1.5+k*.2); tube(.2,1.17,STEEL,at(a,5.75,4.55)@Matrix.Rotation(pi/2,4,'Y'),'hall',24,None,.0); tube(.215,.05,STEEL,at(a+.1*a0,5.75,4.55)@Matrix.Rotation(pi/2,4,'Y'),'hall',24,None,.0)
# lamps
for i in range(8):
    a=(i+.5)/8*2*pi; model('modern_ceiling_lamp_01',at(a,4.55,3.35),'props',1.15,tris=1300); tube(.006,1.7,CHROME,at(a,4.55,5.1),'hall',8,bevel=0)
    p=at(a,4.55,3.62).translation; light('POINT',(p.x,p.y,3.45),62,size=.2)
for i,a in enumerate(DESKS):
    p=at(a,5.0,.75,-.3).translation; light('POINT',p,3.2,(1,.7,.4),.06)
light('AREA',(0,0,4.2),120,(1,.84,.62),2.4,(0,0,0))
for i in range(3,14):
    p=at(i/N*2*pi,R-.4,GAL+1.9).translation; light('POINT',p,9,size=.15)

# ---------- the table. Its rim slopes to whoever stands at it
RT=.905; F,T_=.66,.99; UP=RT; DN=RT-.165; GLASS=RT-.265
lathe([(.66,-.9),(.66,.03),(.36,.12),(.29,.3),(.32,RT-.5),(.68,RT-.35),(.97,RT-.262)],CREAM,'table'); lathe([(.3,.31),(.315,.31),(.315,.35),(.3,.35)],BRASS,'table')
lathe([(.96,RT-.265),(1.02,RT-.255),(1.05,RT-.21),(1.04,RT-.17),(1.0,RT-.158),(T_,DN)],LEATHER,'table',seg=128); lathe([(T_+.004,DN+.001),(T_-.014,DN+.009)],BRASS,'table')
lathe([(T_-.012,DN+.006),(F+.012,UP-.006)],DARK,'table',seg=128); lathe([(F+.014,UP-.007),(F,UP+.004),(F-.015,UP),(.64,RT-.02),(.625,GLASS)],CREAM,'table')
SL=math.atan2(.165,.33)
def rim(t,r,out=0): return Matrix.Rotation(t,4,'Z')@Matrix.Translation((0,-(r+math.sin(SL)*out),UP-(r-F)*math.tan(SL)+math.cos(SL)*out))@Matrix.Rotation(SL,4,'X')   # local z out of the rim, y to the middle
def rb(size,mat,t,r,out,b=.004,tilt=0): return box(size,mat,rim(t,r,out),'table',b,tilt)
def rc(r1,h,mat,t,r,out,r2=None,b=.003): return tube(r1,h,mat,rim(t,r,out),'table',28,r2,b)
def plate(t0,t1,mat,a=F+.03,b=T_-.03): 
    z=lambda r: UP-(r-F)*math.tan(SL)+.002; return lathe([(b,z(b)),(a,z(a))],mat,'table',0,16,t0,t1)
plate(-.735,.735,BLACK)
for s in(-1,1): rb((.006,.27,.008),BRASS,s*.75,.825,.003,.001)
for i in range(18):
    t=.87+i*((2*pi-1.74)/17); k=min(i,17-i)%6; plate(t-.13,t+.13,[GREY,CREAM,STEEL,TEAL,CREAM,GREY][k])
    for x in(-.1,.1):
        for r in(.715,.94): rc(.005,.004,CHROME,t+x*1.15,r,.004)
    if k==0:
        rc(.066,.012,BLACK,t,.83,.007); rc(.05,.04,CREAM,t,.83,.03,.043,.005); rb((.007,.04,.004),ORANGE,t,.845,.051,.001)
        for q in range(13): ob=box((.004,.015,.002),CREAM,rim(t,.83,.004)@Matrix.Rotation((q-6)*.42,4,'Z')@Matrix.Translation((0,.083,0)),'table',0)
    elif k==1:
        for q in range(16): rb((.036,.036,.022),[ORANGE,DARK,TEAL,DARK,OCHRE,DARK,GREY][(q*3+i)%7],t+((q%4)-1.5)*.056,.75+(q//4)*.052,.012,.006)
    elif k==2:
        for x in(-.055,.055):
            rc(.05,.022,CHROME,t+x*1.15,.86,.011); rc(.042,.004,WHITE,t+x*1.15,.86,.0235)
            for q in range(9): box((.0025,.01,.001),BLACK,rim(t+x*1.15,.86,.0262)@Matrix.Rotation((q-4)*.32,4,'Z')@Matrix.Translation((0,.034,0)),'table',0)
            box((.003,.036,.0015),ORANGE,rim(t+x*1.15,.86,.0268)@Matrix.Rotation(x*9+.4,4,'Z')@Matrix.Translation((0,.012,0)),'table',0); rc(.014,.02,BLACK,t+x*1.15,.755,.012)
    elif k==3:
        for x in range(4): rb((.012,.17,.004),BLACK,t+(x-1.5)*.058,.83,.003,.001); rb((.036,.024,.028),[CREAM,ORANGE,CREAM,OCHRE][x],t+(x-1.5)*.058,.79+((x*5+i)%4)*.026,.017,.006)
    elif k==4:
        for x in range(4):
            for q in range(2): rc(.016,.006,CHROME,t+(x-1.5)*.055,.78+q*.09,.005); tube(.006,.04,CHROME,rim(t+(x-1.5)*.055,.78+q*.09,.02)@Matrix.Rotation(.4 if (x+q+i)%3 else -.4,4,'X'),'table',10,.004,.001)
    else:
        rb((.2,.1,.02),CREAM,t,.87,.01,.006); 
        for x in range(9): rb((.012,.075,.008),BLACK,t+(x-4)*.022,.87,.021,.002)
        for x in range(3): rc(.017,.02,[ORANGE,OCHRE,TEAL][x],t+(x-1)*.07,.76,.011)
lathe([(.625,GLASS-.004),(.01,GLASS-.004)],BLACK,'table')
model('binder_notebook',Matrix.Translation((.0,0,-9)),'props',1,('binder_notebook_closed',),tris=900)
SETS['props'].pop()
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; W.node_tree.nodes['Background'].inputs[0].default_value=(.16,.24,.5,1); W.node_tree.nodes['Background'].inputs[1].default_value=.25
S.render.engine='CYCLES'; P=bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type='METAL'; P.get_devices()
for x in P.devices: x.use=x.type=='METAL'
S.cycles.device='GPU'; S.cycles.use_denoising=True; S.cycles.sample_clamp_indirect=4; S.cycles.max_bounces=6
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera=cam; cam.location=(0,-1.6,1.4)
