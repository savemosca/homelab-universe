"""What every place is built with: materials, shapes, models of Poly Haven, lights. Blender axes: metres, z up, y ahead."""
import bpy, bmesh, math, random, os, sys
from mathutils import Vector, Matrix, Euler
PH=os.environ.get('PH',os.path.join(os.path.dirname(os.path.abspath(__file__)),'ph'))
random.seed(7); pi=math.pi
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene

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
LIB={}; PANES=[True]   # False leaves the glass of models out: painted, it would only be black
def model(name,M,to='props',scale=1,only=None,skip=(),tris=None):
    key=(name,only,tris)
    if key not in LIB:
        before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{name}/{name}.gltf'); new=[o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update()
        ms=[o for o in new if o.type=='MESH' and (not only or any(o.name.startswith(k) for k in only)) and not any(s in o.name for s in skip)]
        bm=bmesh.new(); mats=[]
        for o in ms:
            t=o.data.copy(); t.transform(o.matrix_world); base=len(mats); mats+=list(o.data.materials); f0=len(bm.faces); bm.from_mesh(t); bm.faces.ensure_lookup_table()
            for f in bm.faces[f0:]: f.material_index+=base
        if not PANES[0]: bmesh.ops.delete(bm,geom=[f for f in bm.faces if 'glass' in mats[f.material_index].name],context='FACES')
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

def sky(color,power):
    W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; b=W.node_tree.nodes['Background']; b.inputs[0].default_value=(*color,1); b.inputs[1].default_value=power
S.render.engine='CYCLES'; P=bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type='METAL'; P.get_devices()
for x in P.devices: x.use=x.type=='METAL'
S.cycles.device='GPU'; S.cycles.use_denoising=True; S.cycles.sample_clamp_indirect=4; S.cycles.max_bounces=6
S.camera=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); S.collection.objects.link(S.camera)
def three(M):
    """A place in the axes of the app: y up, z to the reader."""
    Y=Matrix.Rotation(-pi/2,4,'X'); return [round(v,5) for c in (Y@M@Y.inverted()).transposed() for v in c]
