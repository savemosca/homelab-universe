"""Builds the room at home where the aquarium stands, out of CC0 models. The middle of the front glass at 0, the floor at z 0."""
from kit import *
PANES[0]=False
X=3.1; FAR=1.56; NEAR=-4.0; HIGH=2.8; DADO=.92
TW,TD,TB,TT=.75,1.36,.80,1.66    # the water: half its width, its depth, bottom and top. src/themes/aquarium/room.ts has the same
TOP=.74                           # the table

# ---------- materials
FLOOR=cloth('floor','herringbone_parquet',.62,(.82,.62,.47),.38); WALNUT=cloth('walnut','walnut_veneer',.8,(.62,.47,.4),.36); DARKWOOD=cloth('darkwood','european_walnut_veneer_04',.9,(.36,.25,.2),.4)
WALL=cloth('wall','beige_wall_001',.8,(.3,.5,.47),.85); PLASTER=cloth('plaster','beige_wall_001',.8,(1.75,1.75,1.8),.85); BRICK=cloth('brick','red_brick_03',.75,(1.0,.82,.72),.85)
VELOUR=cloth('velour','velour_velvet',2,(.42,.3,.28),.9); LEATHER=cloth('leather','brown_leather',1.6,(1.3,.6,.35),.5)
wool=lambda n,c: cloth('wool'+n,'dirty_carpet',1.1,c,.97)
WINE=wool('wine',(.75,.12,.1)); NAVY=wool('navy',(.1,.19,.32)); SAND=wool('sand',(1.15,.9,.6)); GOLD=wool('gold',(1.2,.66,.2))
BRASS=plain('brass','b8904a',.25,1); IRON=plain('iron','1c1b1a',.5,.6); BLACK=plain('black','121110',.4); CREAM=plain('cream','dccdab',.4); CREAM2=plain('cream2','b9a988',.45); WHITE=plain('white','e9e2d2',.35); STONE=plain('stone','6b635a',.6)
SHADE=plain('shade','ffd49a',.8,0,2.6); GLOW=plain('glow','ffdca8',.5,0,9); EMBER=plain('ember','ff6a1c',.6,0,7); SCREEN=plain('screen','0b2a1a',.2,0,.8); TEXT=plain('text','62ff9f',.5,0,3); LED=plain('led','6dff9c',.5,0,4)
BOOKS=[plain(f'book{i}',c,.6) for i,c in enumerate(('6e2a22','274a5c','8f6c2c','38533a','55395a','8a6a4a','3a2a22','a04c2c','20333a'))]

def centre(k,to='props'):
    """One of a set stands beside where the set has its middle."""
    o=SETS[to][k]; c=[v.co for v in o.data.vertices]; m=[(min(v[i] for v in c)+max(v[i] for v in c))/2 for i in(0,1)]; o.matrix_world=o.matrix_world@Matrix.Translation((-m[0],-m[1],-min(v.z for v in c)))
P=lambda x,y,z=0,turn=0: Matrix.Translation((x,y,z))@Matrix.Rotation(turn,4,'Z')
AHEAD=P(0,FAR); LEFT=P(-X,0,0,pi/2); RIGHT=P(X,0,0,-pi/2); BACK=P(0,NEAR,0,pi)    # a wall: local x along it, -y into the room
def put(size,mat,M,x,y,z,to='hall',bevel=.006,tilt=0): return box(size,mat,lay(M,x,y,z),to,bevel,tilt)

# ---------- shell
SETS['floor']=[]
grid(2*X,FAR-NEAR,FLOOR,P(0,(FAR+NEAR)/2,0)@Matrix.Rotation(-pi/2,4,'X'),'floor',24)
grid(2*X,FAR-NEAR,PLASTER,P(0,(FAR+NEAR)/2,HIGH)@Matrix.Rotation(pi/2,4,'X'),'hall',6)
for i in range(5): y=NEAR+.55+i*1.12; box((2*X,.15,.17),DARKWOOD,P(0,y,HIGH-.085),'hall',.012)
WIN=[(-1.93,.98),(1.93,.98)]; WZ=(.98,2.32)
def wall(M,long,holes=(),bare=()):
    """`holes`: windows, middle and width. `bare`: from, to, where no panels are needed."""
    x=-long/2
    for c,w in [*sorted(holes),(long/2,0)]:
        e=c-w/2
        if e>x: put((e-x,.1,HIGH),WALL,M,(x+e)/2,.05,HIGH/2,'hall',0)
        if w: put((w,.1,WZ[0]),WALL,M,c,.05,WZ[0]/2,'hall',0); put((w,.1,HIGH-WZ[1]),WALL,M,c,.05,(HIGH+WZ[1])/2,'hall',0)
        x=c+w/2
    n=round(long/.52); w=long/n
    free=lambda x: not any(a<x<b for a,b in bare)
    for i in range(n):
        x=-long/2+(i+.5)*w
        if not free(x): continue
        put((w,.02,DADO-.1),WALNUT,M,x,-.01,DADO/2+.02,'hall',0); put((.075,.022,DADO-.1),WALNUT,M,x-w/2,-.03,DADO/2+.02,'hall',.004)
        for z,h in ((.5,.62),): put((w-.15,.018,h),WALNUT,M,x,-.026,z,'hall',.012)
        for z,h,d,m in ((.075,.15,.045,DARKWOOD),(DADO,.045,.06,DARKWOOD),(DADO-.045,.03,.04,WALNUT)): put((w,d,h),m,M,x,-d/2,z,'hall',.008)
    for z,h,d in ((HIGH-.03,.06,.09),(HIGH-.085,.05,.055),(2.42,.02,.02)): put((long,d,h),DARKWOOD,M,0,-d/2,z,'hall',.01)
wall(AHEAD,2*X,WIN); wall(LEFT,8.0,(),((-1.75,-.05),)); wall(RIGHT,8.0); wall(BACK,2*X,(),((-2.75,-1.65),))

# ---------- windows, with the night outside and curtains
def night():
    m,t,b=nodes('night'); g=t.nodes.new('ShaderNodeTexCoord'); s=t.nodes.new('ShaderNodeSeparateXYZ'); r=t.nodes.new('ShaderNodeValToRGB'); t.links.new(g.outputs['Generated'],s.inputs[0]); t.links.new(s.outputs['Y'],r.inputs[0])
    e=r.color_ramp.elements; e[0].color=(.05,.12,.2,1); e[1].color=(.004,.01,.035,1); b.inputs['Base Color'].default_value=(0,0,0,1); t.links.new(r.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=1.1; return m
NIGHT=night(); STAR=plain('star','dfeaff',.5,0,3); MOON=plain('moon','fff3d0',.5,0,3.4); TREE=plain('tree','04080a',.9,0,.4); HOUSE=plain('house','ffb45a',.5,0,2.4)
for c,w in WIN:
    h=WZ[1]-WZ[0]; z=sum(WZ)/2; grid(w+.9,h+.7,NIGHT,lay(AHEAD,c,.6,z),'hall')
    for i in range(34): put((.007,.002,.007),STAR,AHEAD,c+random.uniform(-.6,.6),.585,z+random.uniform(-.1,.85),'hall',0)
    for i in range(11):
        k=random.uniform(.22,.5); tx=c-.62+i*.124
        for q in range(3): tube(k*(.24-q*.06),k*.5,TREE,lay(AHEAD,tx,.55-.01*(i%3),z-.72+k*(.3+q*.3)),'hall',7,0,0)
    if c<0: tube(.075,.004,MOON,lay(AHEAD,c+.1,.58,z+.36),'hall',28,None,0,True)
    else:
        for x,y in ((-.2,-.45),(-.16,-.45),(.22,-.5)): put((.022,.004,.03),HOUSE,AHEAD,c+x,.53,z+y,'hall',0)
    for x in(-w/2,w/2): put((.06,.15,h),WHITE,AHEAD,c+x,.0,z,'hall',.008); put((.09,.03,h+.18),WALNUT,AHEAD,c+x*1.1,-.015,z,'hall',.008)
    put((w,.15,.06),WHITE,AHEAD,c,0,WZ[1],'hall',.008); put((w+.2,.03,.1),WALNUT,AHEAD,c,-.015,WZ[1]+.05,'hall',.008); put((w+.26,.24,.04),WALNUT,AHEAD,c,-.05,WZ[0]-.01,'hall',.012)
    put((.05,.05,h),WHITE,AHEAD,c,.05,z,'hall',.008)
    for q in(-.25,.25):
        for k in(.34,.68): put((w/2,.03,.028),WHITE,AHEAD,c+q*w,.05,WZ[0]+h*k,'hall',.005)
    tube(.014,w+.72,BRASS,lay(AHEAD,c,-.12,2.5)@Matrix.Rotation(pi/2,4,'Y'),'hall',14)
    for q in(-1,1):
        torus(.0,.028,BRASS,lay(AHEAD,c+q*(w/2+.37),-.12,2.5),'hall',12,8)
        # cloth hangs in folds, held back by a cord
        bm=bmesh.new(); C=64; rows=[]
        for j in range(19):
            v=j/18; zz=2.49-v*2.42; tie=math.exp(-((v-.58)/.16)**2); span=.36*(1-.55*tie)*(1+.12*max(0,v-.6)); r_=[]
            for i in range(C+1):
                u=i/C; r_.append(bm.verts.new((u*span,-.12+.034*(1-.4*tie)*math.sin(u*2*pi*7+.5*math.sin(v*5))-.05*tie*math.sin(u*pi),zz)))
            rows.append(r_)
        for a_,b_ in zip(rows,rows[1:]):
            for i in range(C): bm.faces.new((a_[i],b_[i],b_[i+1],a_[i+1]))
        o=mesh(bm); o.matrix_world=lay(AHEAD,c+q*(w/2+.36),0,0)@Matrix.Diagonal((-q,1,1,1)); done(o,VELOUR,'hall',0,True); torus(.085,.012,BRASS,lay(AHEAD,c+q*(w/2+.27),-.13,1.09),'hall',24,6)

# ---------- the table: a chest of walnut that carries all that water
W2=1.36; Y0=-.42
box((2*W2,FAR-Y0-.02,.045),WALNUT,P(0,(FAR+Y0)/2,TOP-.0225),'near',.012); box((2*W2-.06,FAR-Y0-.05,.03),DARKWOOD,P(0,(FAR+Y0)/2+.012,TOP-.06),'near',.008)
box((2*W2-.12,FAR-Y0-.1,.5),WALNUT,P(0,(FAR+Y0)/2+.04,.42),'near',.006); box((2*W2-.06,FAR-Y0-.06,.1),DARKWOOD,P(0,(FAR+Y0)/2+.02,.13),'near',.01)
for i in range(4):
    x=(i-1.5)*.645
    for z,h in ((.56,.17),(.33,.24)):
        box((.6,.03,h),DARKWOOD,P(x,Y0+.085,z),'near',.006); box((.555,.03,h-.045),WALNUT,P(x,Y0+.072,z),'near',.01)
        for q in(-.15,.15): tube(.017,.012,BRASS,P(x+q,Y0+.05,z),'near',18,None,.003,True); torus(.0,.013,BRASS,P(x+q,Y0+.036,z),'near',16,8)
for x in(-1.29,1.29):
    lathe([(.03,0),(.045,.02),(.045,.05),(.028,.07),(.05,.12),(.05,.17)],DARKWOOD,'near',0,24).matrix_world=P(x,Y0+.09)
    for q in(-.022,0,.022): tube(.008,.44,WALNUT,P(x+q,Y0+.075,.42),'near',10)

# ---------- the frame of the tank, which is all there is of this in a real room
def rim(z,h,o,mat,b=.006):
    for y in(-o/2,TD+o/2): box((2*TW+2*o,o,h),mat,P(0,y,z),'table',b)
    for x in(-1,1): box((o,TD,h),mat,P(x*(TW+o/2),TD/2,z),'table',b)
rim(TOP+.03,.06,.045,DARKWOOD,.01); rim(TB-.004,.03,.028,WALNUT); rim(TB-.006,.006,.031,BRASS,.002); rim(TT+.005,.03,.024,WALNUT); rim(TT+.004,.006,.027,BRASS,.002)
for x in(-1,1):
    for y in(-.006,TD+.006): box((.02,.02,TT-TB),IRON,P(x*(TW+.006),y,(TT+TB)/2),'table',.004)
    for z in(TB+.035,TT-.035): box((.034,.034,.045),BRASS,P(x*(TW+.004),-.006,z),'table',.005)
box((2*TW+.03,TD+.03,.02),BLACK,P(0,TD/2,TT+.03),'table',0)
box((2*TW+.07,TD+.06,.085),WALNUT,P(0,TD/2,TT+.085),'table',.02); box((2*TW+.1,TD+.09,.016),DARKWOOD,P(0,TD/2,TT+.134),'table',.006); box((2*TW+.074,TD+.064,.006),BRASS,P(0,TD/2,TT+.05),'table',.002)
for x in(-.38,.38): box((.12,.012,.016),BRASS,P(x,-.036,TT+.085),'table',.005)
box((.2,.006,.03),BRASS,P(0,-.047,TOP+.03),'table',.002)
box((.08,.055,.13),BLACK,P(.62,-.03,TT-.03),'table',.01); box((.007,.004,.007),LED,P(.6,-.059,TT+.005),'table',0); tube(.009,.5,BLACK,P(.62,.012,TT-.3),'table',12)
box((.018,.006,.17),WHITE,P(-.68,-.006,TB+.52),'table',.003); box((.004,.003,.1),plain('mercury','d8402c',.4),P(-.68,-.0105,TB+.505),'table',0)
WATER=plain('water','8fd3dc',.5,0,.8); o=box((2*TW-.01,TD-.01,TT-TB-.02),WATER,P(0,TD/2,(TT+TB)/2),'table',0); SETS['table'].remove(o)    # shines, and is not there

# ---------- on the table
model('industrial_pipe_lamp',P(-1.1,.12,TOP,-.5),'near',1.45); L0=P(-1.1,.12,TOP,-.5)@Vector((0,-.12,.4))
def pile(x,y,z,books,to='near'):
    for w,d,h,c,t in books:
        M=P(x,y,z,t); box((w,d,.006),BOOKS[c],M@Matrix.Translation((0,0,.003)),to,.002); box((w-.012,d-.014,h-.012),CREAM,M@Matrix.Translation((-.003,0,h/2)),to,.001); box((w,d,.006),BOOKS[c],M@Matrix.Translation((0,0,h-.003)),to,.002); box((.008,d,h),BOOKS[c],M@Matrix.Translation((w/2-.002,0,h/2)),to,.003); z+=h
    return z
z=pile(-.93,-.24,TOP,[(.25,.18,.04,0,.12),(.23,.165,.032,1,-.1),(.2,.15,.028,2,.22)]); model('tea_set_01',P(-.93,-.24,z),'near',1.1,('tea_set_01_cup_small_01',)); centre(-1,'near')
TIN=plain('tin','c8452e',.35); tube(.036,.09,TIN,P(.5,-.25,TOP+.045),'near',28); tube(.0365,.04,CREAM,P(.5,-.25,TOP+.045),'near',28,None,0); tube(.038,.012,WHITE,P(.5,-.25,TOP+.094),'near',28)
for i in range(12): tube(.003,.0015,[TIN,BOOKS[2],BOOKS[3]][i%3],P(.58+random.uniform(-.03,.05),-.25+random.uniform(-.06,.06),TOP+.001),'near',6,None,0)
model('lambis_shell',P(-.45,-.26,TOP,.6),'near',1.1)
# the old computer through whose screen one dives in, still on
C=P(1.08,.16,TOP,-.32)
def pc(size,mat,x,y,z,b=.01,tilt=0): return box(size,mat,lay(C,x,y,z),'near',b,tilt)
pc((.36,.34,.05),CREAM2,0,0,.025); pc((.38,.36,.34),CREAM,0,0,.235,.022); pc((.32,.03,.25),CREAM2,0,-.172,.27,.012); pc((.265,.012,.195),BLACK,0,-.186,.275,.014); pc((.235,.004,.165),SCREEN,0,-.1935,.275,0)
for i in range(8): w=random.uniform(.05,.16); pc((w,.002,.007),TEXT,-.105+w/2+(i%3)*.012,-.197,.34-i*.018,0)
pc((.13,.01,.012),BLACK,.07,-.183,.105,.003); pc((.04,.006,.014),TIN,-.13,-.183,.105,.002); 
for i in range(9): pc((.2,.004,.004),CREAM2,0,.0+.0,.4065,0) if i==0 else None
K=P(.98,-.245,TOP,-.12); box((.36,.13,.022),CREAM2,lay(K,0,0,.014),'near',.006,.06)
for r_ in range(4):
    for i in range(12): box((.022,.021,.012),CREAM,lay(K,(i-5.5)*.027+r_*.004,.042-r_*.027,.03-r_*.0015),'near',.003)
model('potted_plant_04',P(-1.13,.62,TOP),'near',.8,tris=9000); model('concrete_cat_statue',P(1.12,.72,TOP,-.4),'near',1.15,tris=5000); model('brass_vase_01',P(1.13,1.15,TOP),'near',.75,tris=5000); model('book_encyclopedia_set_01',P(-1.05,1.0,TOP,-pi/2),'near',1,tris=9000)

# ---------- over it
WH=lay(AHEAD,0,-.05,2.24)
torus(.2,.016,WALNUT,WH@Matrix.Rotation(pi/2,4,'X'),'hall',56,10); torus(.2,.006,BRASS,WH@Matrix.Translation((0,-.016,0))@Matrix.Rotation(pi/2,4,'X'),'hall',56,6); tube(.042,.05,BRASS,WH,'hall',28,None,.008,True)
for i in range(8): A=WH@Matrix.Rotation(i*pi/4,4,'Y'); tube(.009,.2,WALNUT,A@Matrix.Translation((0,0,.1)),'hall',10); tube(.007,.09,WALNUT,A@Matrix.Translation((0,0,.255)),'hall',10,.012)
tube(.012,.4,BRASS,lay(AHEAD,0,-.13,2.68)@Matrix.Rotation(pi/2,4,'Y'),'hall',12); put((.012,.12,.012),BRASS,AHEAD,0,-.06,2.68,'hall',.003)

# ---------- left: the fire
F=lay(LEFT,-.9)
def fb(size,mat,x,y,z,b=.006,to='hall'): return box(size,mat,lay(F,x,y,z),to,b)
for x in(-.58,.58): fb((.36,.42,.82),BRICK,x,-.21,.41,.008)
fb((1.52,.42,.34),BRICK,0,-.21,.99,.008); fb((1.36,.3,HIGH-1.24),PLASTER,0,-.15,(HIGH+1.24)/2,.008); fb((.8,.04,.82),IRON,0,-.03,.41,0); fb((.8,.4,.03),STONE,0,-.2,.015,0)
for x in(-.395,.395): fb((.01,.38,.82),BLACK,x,-.2,.41,0)
fb((1.8,.42,.07),STONE,0,-.52,.035,.012); fb((1.86,.54,.055),DARKWOOD,0,-.27,1.21,.014); fb((1.74,.48,.04),WALNUT,0,-.24,1.165,.01)
for x in(-.68,.68): fb((.12,.08,.16),WALNUT,x,-.45,1.07,.014)
for i in range(5): fb((.014,.26,.014),IRON,(i-2)*.09,-.24,.12,.003)
for x in(-.24,.24): fb((.02,.02,.3),IRON,x,-.38,.17,.004); torus(.0,.022,BRASS,lay(F,x,-.38,.33),'hall',14,8)
BARK=cloth('bark','dark_wood',1.5,(.3,.24,.2),.95)
for x,y,z,t,k in((-.05,-.2,.17,.1,.052),(.05,-.28,.165,-.15,.045),(0,-.24,.25,.5,.045),(.02,-.22,.31,-.35,.036)): tube(k,.46,BARK,lay(F,x,y,z,t)@Matrix.Rotation(pi/2,4,'Y'),'hall',14)
for i in range(26): a=random.uniform(-.2,.2); fb((.04,.035,.022),EMBER,a,random.uniform(-.32,-.16),random.uniform(.125,.14),0)
FIRE=lay(F,0,-.25,.3)
model('fancy_picture_frame_02',lay(F,0,-.33,1.92),'props',1.3,tris=12000); model('brass_candleholders',lay(F,-.72,-.25,1.2385),'props',.6,('brass_candleholder_02',),tris=5000); model('antique_ceramic_vase_01',lay(F,.7,-.25,1.2385),'props',.8,tris=5000)
centre(-2)
model('wicker_basket_01',lay(F,1.12,-.24,0,.2),'props',1.15,tris=6000)
for i in range(6): tube(.035,.34,BARK,lay(F,1.12+(i%3-1)*.075,-.24,.09+.06*(i//3),.2+random.uniform(-.1,.1))@Matrix.Rotation(pi/2,4,'X'),'hall',10)
for x,l in((-1.0,.62),(-1.06,.58)): tube(.006,l,IRON,lay(F,x,-.12,l/2+.02),'hall',8)

# ---------- books on both sides of it
def shelves(M,w,high,keep=()):
    d=.32; n=6; s_=lambda size,mat,x,y,z,b=.005: box(size,mat,lay(M,x,y,z),'hall',b)
    for x in(-w/2,w/2): s_((.04,d,high),WALNUT,x,-d/2,high/2)
    s_((w,.012,high),DARKWOOD,0,-.012,high/2,0); s_((w+.12,d+.05,.05),DARKWOOD,0,-d/2-.01,high,.014); s_((w,d,.1),DARKWOOD,0,-d/2,.05)
    step=(high-.12)/n
    for k in range(n):
        z=.1+k*step; s_((w-.03,d-.01,.028),WALNUT,0,-d/2,z); x=-w/2+.035
        while x<w/2-.07:
            if any(q==k and a<x<b for q,a,b in keep): x+=.03; continue
            if random.random()<.04: x+=random.uniform(.04,.1); continue
            t=random.uniform(.02,.05); h=random.uniform(.19,min(.3,step-.06)); q=random.uniform(.15,.2); m=random.choice(BOOKS); s_((t,q,h),m,x+t/2,-d+.04+q/2,z+.014+h/2,.004)
            if random.random()<.45:
                for e in(.18,.82): s_((t+.0012,.003,.006),BRASS,x+t/2,-d+.039,z+.014+h*e,0)
            x+=t+.0015
SH=lay(LEFT,.78); shelves(SH,1.25,2.36,((3,-.2,.2),(4,.2,.5))); model('marble_bust_01',lay(SH,0,-.17,.1+3*(2.24/6)+.014),'props',.62,tris=6000); model('ceramic_vase_02',lay(SH,.36,-.17,.1+4*(2.24/6)+.014),'props',.8,tris=3000)
SH=lay(LEFT,-2.72); shelves(SH,1.4,2.36,((3,.1,.5),(2,-.5,-.1))); model('brass_vase_03',lay(SH,.3,-.18,.1+3*(2.24/6)+.014),'props',1.2,tris=2600); model('ceramic_vase_04',lay(SH,-.3,-.18,.1+2*(2.24/6)+.014),'props',.85,tris=3000)

# ---------- right: a chair to read in, the clock, a cabinet
model('ArmChair_01',P(2.25,.62,0,-.85),'props'); model('side_table_tall_01',P(2.72,-.05),'props',.8); 
LX,LY=2.72,1.17; lathe([(.0,.0),(.16,.0),(.165,.015),(.1,.03),(.02,.05),(.012,.08)],BRASS,'hall',0,32).matrix_world=P(LX,LY); tube(.011,1.45,BRASS,P(LX,LY,.78),'hall',14)
o=lathe([(.24,1.4),(.15,1.72)],SHADE,'hall',0,40); o.matrix_world=P(LX,LY); torus(.24,.006,BRASS,P(LX,LY,1.4),'hall',40,6); torus(.15,.006,BRASS,P(LX,LY,1.72),'hall',40,6)
CL=lay(RIGHT,.5,-.24); model('vintage_grandfather_clock_01',CL,'props',1,None,('Hand',))
model('vintage_cabinet_01',lay(RIGHT,1.95,-.4),'props',1,tris=26000)
pile(2.72,-.05,.61,[(.18,.13,.026,3,.4),(.16,.12,.022,7,.1)],'hall')

# ---------- behind: the sofa, a low table, the way out
model('sofa_03',P(-.45,NEAR+.55,0,pi),'props'); model('CoffeeTable_01',P(-.45,-2.42),'props',.9)
model('chess_set',P(-.7,-2.42,.468,.1),'props',.8,tris=26000); model('tea_set_01',P(-.02,-2.36,.468,.5),'props',1,('tea_set_01_teapot',),tris=6000); centre(-1)
for x,y,t in((.1,-2.62,.4),(-.14,-2.62,2.2)): model('tea_set_01',P(x,y,.468),'props',1,('tea_set_01_saucer_circular_03',),tris=900); centre(-1); model('tea_set_01',P(x,y,.474,t),'props',.8,('tea_set_01_cup_small_02',),tris=2500); centre(-1)
model('Ottoman_01',P(1.35,-2.6,0,.4),'props',.85); model('potted_plant_01',P(-2.45,NEAR+.45),'props',1.15,tris=26000); model('Ukulele_01',P(1.18,NEAR+.17,.03)@Matrix.Rotation(-.16,4,'X')@Matrix.Rotation(pi,4,'Z'),'props',1.5,tris=6000)
for n,x,z,k in(('fancy_picture_frame_01',-.45,1.86,1.4),('hanging_picture_frame_03',.42,1.8,1.0),('hanging_picture_frame_03',-1.32,1.8,1.0)): model(n,lay(BACK,-x,-.03,z),'props',k,tris=9000)
DR=lay(BACK,-2.2)
def dr(size,mat,x,y,z,b=.01): return box(size,mat,lay(DR,x,y,z),'hall',b)
dr((.92,.05,2.08),DARKWOOD,0,-.02,1.04); 
for x in(-.5,.5): dr((.11,.07,2.16),WALNUT,x,-.03,1.08)
dr((1.2,.08,.13),WALNUT,0,-.035,2.2)
for x in(-.21,.21):
    for z,h in((.42,.6),(1.1,.52),(1.72,.5)): dr((.34,.025,h),WALNUT,x,-.05,z,.014)
torus(.0,.027,BRASS,lay(DR,.38,-.1,1.0),'hall',18,10); dr((.05,.012,.16),BRASS,.38,-.05,1.0,.004)

# ---------- the rug, woven: bands, and lozenges in the field
RY=-1.95; RW,RD=3.3,2.5
BANDS=((WINE,0),(SAND,.09),(NAVY,.12),(GOLD,.34),(SAND,.37),(WINE,.4))
for i,(m,e) in enumerate(BANDS):
    w,d,z=RW/2-e,RD/2-e,.006+i*.0016
    if i==5: box((2*w,2*d,.012),m,P(0,RY,z),'near',0); continue
    k=BANDS[i+1][1]-e+.004
    for q in(-1,1): box((2*w,k,.012),m,P(0,RY+q*(d-k/2),z),'near',0); box((k,2*(d-k),.012),m,P(q*(w-k/2),RY,z),'near',0)
def lozenge(x,y,a,b,m,z):
    bm=bmesh.new(); v=[bm.verts.new(p) for p in((x-a,y,z),(x,y-b,z),(x+a,y,z),(x,y+b,z))]; bm.faces.new(v); done(mesh(bm),m,'near')
for k,(a,b,m) in enumerate(((1.0,.72,NAVY),(.9,.64,GOLD),(.84,.6,WINE),(.52,.38,SAND),(.44,.32,NAVY),(.2,.15,GOLD))): lozenge(0,RY,a,b,m,.0212+k*.0014)
for sx in(-1,1):
    for sy in(-1,1): 
        for k,(a,b,m) in enumerate(((.24,.2,SAND),(.19,.155,NAVY),(.09,.075,GOLD))): lozenge(sx*.92,RY+sy*.58,a,b,m,.0212+k*.0014)
for i in range(17):
    for sy in(-1,1): lozenge(-1.3+i*2.6/16,RY+sy*(RD/2-.23),.055,.07,[GOLD,SAND][i%2],.0165)
for i in range(11):
    for sx in(-1,1): lozenge(sx*(RW/2-.23),RY-.88+i*1.76/10,.07,.055,[GOLD,SAND][i%2],.0165)
for i in range(96):
    for sx in(-1,1): box((.06,.008,.003),SAND,P(sx*(RW/2+.03),RY-RD/2+(i+.5)*RD/96,.002,random.uniform(-.2,.2)),'near',0)

# ---------- the lamp in the middle
O=P(-.2,-2.42); tube(.006,.3,BRASS,lay(O,0,0,HIGH-.15),'hall',10); lathe([(.07,HIGH-.001),(.06,HIGH-.03),(.01,HIGH-.045)],BRASS,'hall',0,28).matrix_world=O
lathe([(.21,HIGH-.5),(.17,HIGH-.3)],SHADE,'hall',0,44).matrix_world=O; lathe([(.01,HIGH-.495),(.2,HIGH-.495)],SHADE,'hall',0,44).matrix_world=O
for r_,z in((.21,HIGH-.5),(.17,HIGH-.3)): torus(r_,.006,BRASS,lay(O,0,0,z),'hall',44,6)

# ---------- light
light('POINT',FIRE.translation+Vector((.06,0,.1)),62,(1,.36,.1),.12); light('POINT',(LX,LY,1.5),42,(1,.68,.36),.1); light('POINT',(-.2,-2.42,HIGH-.6),66,(1,.72,.44),.2)
light('SPOT',L0,26,(1,.72,.42),.04,(L0.x+.15,L0.y-.25,TOP),2.1); light('AREA',(0,FAR-.25,2.66),5,(1,.78,.5),.3,(0,FAR,2.2)); light('AREA',(0,-.14,TT-.05),7,(.45,.95,1),.5,(0,-.4,0))
for c,w in WIN: light('AREA',(c,FAR+.3,2.1),5,(.4,.6,1),.7,(c*.8,-1,0))
sky((.1,.16,.3),.12)

EYE=Vector((0,-.95,1.55)); LEAFY={'potted_plant'}; random.seed(3)
VIEWS=[Vector((random.uniform(-1.5,1.5),random.uniform(-1.9,-.55),random.choice((1.1,1.45,1.75)))) for _ in range(34)]
PLACES={'fire':three(FIRE),'clock':three(CL),'lamp':three(Matrix.Translation((LX,LY,1.55)))}
