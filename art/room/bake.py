"""Paints the light of the room on it, and leaves out what nobody can see from the platform. Some four minutes on a good graphics card.
Q (size of the pictures) and SPP (samples) make a quick trial: Q=.25 SPP=8 python bake.py. OUT is where it goes."""
import sys,time,json,os,numpy as np
T0=time.time(); HERE=os.path.dirname(os.path.abspath(__file__)); Q=float(os.environ.get('Q','1')); SPP=int(os.environ.get('SPP','64')); OUT=os.environ.get('OUT',os.path.join(HERE,'out')); os.makedirs(OUT,exist_ok=True)
sys.path.insert(0,HERE); from build import *
from mathutils.bvhtree import BVHTree
def say(*a): print('LOG',round(time.time()-T0),*a,flush=True)
EYE=Vector((0,-1.6,1.4)); SIZE={'table':2048,'near':4096,'hall':4096,'props':4096}
bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
def join(name):
    keep=[];own=[]
    for o in SETS[name]:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world)
        if o.matrix_world.determinant()<0: me.flip_normals()
        n=len(me.vertices); co=np.empty(n*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
        d=np.sort(np.linalg.norm(co-np.array(EYE),axis=1))[n//10]
        w=min(1.5,max(.3,2.4/max(.6,d))); at_=me.attributes.new('w','FLOAT','FACE'); at_.data.foreach_set('value',np.full(len(me.polygons),w,dtype=np.float32))
        had=len(me.uv_layers)>0
        if had:
            me.uv_layers[0].name='UVMap'; 
            while len(me.uv_layers)>1: me.uv_layers.remove(me.uv_layers[-1])
        else: me.uv_layers.new(name='UVMap')
        b=me.uv_layers.new(name='bake')
        if had: uv=np.empty(len(me.loops)*2,dtype=np.float32); me.uv_layers['UVMap'].data.foreach_get('uv',uv); b.data.foreach_set('uv',uv)
        # A copy that box projection can use: where things are, before they were joined
        ob=bpy.data.objects.new('j',me); S.collection.objects.link(ob); (keep if had else own).append(ob)
    def one(obs):
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.join(); return bpy.context.object
    parts=[]
    if own:
        o=one(own); o.data.uv_layers['bake'].active=True; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.2,island_margin=0,area_weight=0,correct_aspect=False,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); parts.append(o)
    if keep: parts.append(one(keep))
    o=one(parts) if len(parts)>1 else parts[0]; o.name=name; return o
J={k:join(k) for k in SETS}; 
for v in SETS.values():
    for o in v: bpy.data.objects.remove(o)
say('joined',{k:len(o.data.polygons) for k,o in J.items()})
# what nobody can see from the platform goes
def tree(o): me=o.data; return [v.co.copy() for v in me.vertices],[tuple(p.vertices) for p in me.polygons]
V,P_=[],[]
for k in('near','hall','props'):
    v,p=tree(J[k]); b=len(V); V+=v; P_+=[tuple(i+b for i in q) for q in p]
B=BVHTree.FromPolygons(V,P_); random.seed(3); views=[EYE]+[Vector((math.sin(t)*r,-math.cos(t)*r,h)) for t,r,h in [(random.uniform(0,2*pi),random.uniform(1.15,2.7),random.choice((1.05,1.4,1.75))) for _ in range(34)]]
leafy={'potted_plant'}
for k in('near','hall','props'):
    me=J[k].data; dead=[]; mats=[any(s in (m.name if m else '') for s in leafy) for m in me.materials]
    for p in me.polygons:
        c=p.center; n=p.normal; pts=[c]+[c.lerp(me.vertices[i].co,.8) for i in p.vertices[:3]]; ok=False; both=mats[p.material_index]
        for e in views:
            for q in pts[:1] if e is not EYE else pts:
                d=q-e; L=d.length; d/=L
                if d.dot(n)>-.02 and not both: continue
                h=B.ray_cast(e,d,L+.01)
                if h[0] is None or h[3]>L-.012: ok=True; break
            if ok: break
        if not ok and p.area<.02: dead.append(p.index)
    bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.faces[i] for i in dead],context='FACES'); bm.to_mesh(me); bm.free(); me.update()
    say('culled',k,len(dead),'left tris',sum(len(p.vertices)-2 for p in me.polygons))
# the hidden parts still cast light and shade: near enough without
def unwrap(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; me=o.data; me.uv_layers['bake'].active=True
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    n=len(me.loops); uv=np.empty(n*2,dtype=np.float32); L=me.uv_layers['bake'].data; L.foreach_get('uv',uv); w=np.empty(len(me.polygons),dtype=np.float32); me.attributes['w'].data.foreach_get('value',w); tot=np.empty(len(me.polygons),dtype=np.int32); me.polygons.foreach_get('loop_total',tot); W=np.repeat(w,tot)
    uv=uv.reshape(-1,2)*W[:,None]; L.foreach_set('uv',uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,rotate_method='CARDINAL',scale=True,margin_method='FRACTION',margin=1.6/SIZE[o.name],shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); say('unwrapped',o.name)
for o in J.values(): unwrap(o)
S.camera.location=EYE; S.cycles.samples=SPP; S.cycles.use_denoising=True; r=S.render.bake; r.view_from='ACTIVE_CAMERA'; r.use_clear=True; r.margin=6; r.margin_type='EXTEND'; r.use_selected_to_active=False
S.cycles.sample_clamp_direct=8; S.cycles.sample_clamp_indirect=2; S.cycles.use_adaptive_sampling=True
DN=None
for k,o in J.items():
    if os.environ.get('ONLY') and k not in os.environ['ONLY']: continue
    px=int(SIZE[k]*Q); im=bpy.data.images.new('bake_'+k,px,px,float_buffer=True,alpha=False)
    for m in o.data.materials:
        t=m.node_tree; n=t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage'); n.name='BAKE'; n.image=im; t.nodes.active=n
        for x in t.nodes: x.select=(x==n)
        # Images of the models look at the first map of the surface
        for x in t.nodes:
            if x.type=='TEX_IMAGE' and x!=n and not x.inputs['Vector'].is_linked and x.projection!='BOX': u=t.nodes.new('ShaderNodeUVMap'); u.uv_map='UVMap'; t.links.new(u.outputs[0],x.inputs['Vector'])
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; o.data.uv_layers['bake'].active=True; o.data.uv_layers['bake'].active_render=True
    bpy.ops.object.bake(type='COMBINED'); a=np.empty(px*px*4,dtype=np.float32); im.pixels.foreach_get(a); np.save(f'{OUT}/{k}.npy',a.reshape(px,px,4)[::-1,:,:3].astype(np.float16)); say('baked',k)
for k,o in J.items():
    me=o.data; me.uv_layers.remove(me.uv_layers['UVMap']); me.materials.clear(); m=bpy.data.materials.new(k); me.materials.append(m); 
    for a in [a.name for a in me.attributes if a.name=='w']: me.attributes.remove(me.attributes[a])
bpy.ops.object.select_all(action='DESELECT')
for o in J.values(): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/room.glb',use_selection=True,export_normals=False,export_materials='PLACEHOLDER',export_yup=True,export_apply=False)
Y=Matrix.Rotation(-pi/2,4,'X'); Yi=Y.inverted(); three=lambda M:[round(v,5) for c in (Y@M@Yi).transposed() for v in c]
anchors={'screens':[three(M) for M in SCREENS],'reels':[three(at(s*4/N*2*pi,R-.8,PIT+y,x)) for s in(1,-1) for x in(-.92,0,.92) for y in(1.75,1.1)],'boards':[three(at(s*3/N*2*pi,R-.215,1.9)) for s in(-1,1)],'sign':three(at(0,R-.145,4.42)),'clocks':[three(at(a,R-.13,4.42)) for a in CLOCKS]}
json.dump(anchors,open(f'{OUT}/anchors.json','w')); say('done')
