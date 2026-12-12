import bpy, math, os
OUT = r"D:\Test Game Develop\public\assets\pixel"
BLEND = r"D:\Test Game Develop\assets_source\ashen_realm_props.blend"
os.makedirs(OUT, exist_ok=True); os.makedirs(os.path.dirname(BLEND), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.engine = 'CYCLES'; scn.cycles.samples = 16; scn.cycles.use_adaptive_sampling = True; scn.cycles.max_bounces = 3
scn.render.film_transparent = True; scn.render.image_settings.file_format = 'PNG'; scn.render.image_settings.color_mode = 'RGBA'; scn.render.resolution_percentage = 100
world = bpy.data.worlds.new("World"); world.use_nodes = True
bg = world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.04,0.035,0.055,1.0); bg.inputs[1].default_value = 0.7; scn.world = world
def add_sun(n,l,r,e,c): bpy.ops.object.light_add(type='SUN',location=l,rotation=r); s=bpy.context.object; s.name=n; s.data.energy=e; s.data.color=c; return s
add_sun("Key",(4,-4,6),(0.7,0,0.5),3.4,(1.0,0.84,0.65)); add_sun("Rim",(-4,4,5),(0.9,0,-0.5),1.7,(0.45,0.65,0.98))
bpy.ops.object.camera_add(location=(3.8,-5.2,4.6)); cam=bpy.context.object; cam.data.type='ORTHO'
bpy.ops.object.empty_add(type='PLAIN_AXES',location=(0,0,0.7)); tgt=bpy.context.object; tgt.name='CamTarget'
con=cam.constraints.new('TRACK_TO'); con.target=tgt; con.track_axis='TRACK_NEGATIVE_Z'; con.up_axis='UP_Y'; scn.camera=cam
def mm(n,c,r=0.6,m=0.0,em=(0,0,0),es=0.0):
    mat=bpy.data.materials.new(n); mat.use_nodes=True; bsdf=mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs['Base Color'].default_value=(*c,1.0); bsdf.inputs['Metallic'].default_value=m; bsdf.inputs['Roughness'].default_value=r
    if es>0: bsdf.inputs['Emission Color'].default_value=(*em,1.0); bsdf.inputs['Emission Strength'].default_value=es
    tx=mat.node_tree.nodes.new('ShaderNodeTexNoise'); tx.inputs['Scale'].default_value=40.0
    bp=mat.node_tree.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=0.25
    mat.node_tree.links.new(tx.outputs['Fac'],bp.inputs['Height']); mat.node_tree.links.new(bp.outputs['Normal'],bsdf.inputs['Normal']); return mat
def bv(o,w=0.02): m=o.modifiers.new("Bevel",'BEVEL'); m.width=w; m.segments=3; m.profile=0.7
cols={}
def bp(c):
    m=mm("MS",(0.35,0.33,0.32),0.85)
    for r,d,loc,v,n in [(0.45,0.16,(0,0,0.08),16,"Plinth"),(0.32,1.5,(0,0,0.83),8,"Shaft"),(0.48,0.2,(0,0,1.65),12,"Capital")]:
        bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=d,location=loc,vertices=v); o=bpy.context.object; o.name=n; bv(o,0.015 if n=="Shaft" else 0.02); o.data.materials.append(m); c.objects.link(o); bpy.context.collection.objects.unlink(o)
def bb(c):
    m_iron=mm("MI",(0.12,0.11,0.1),0.3,0.95); m_coal=mm("MC",(0.05,0.04,0.05),0.9)
    m_flame_orange=mm("MF_O",(0.1,0.05,0.02),0.9,0.0,(0.95,0.28,0.03),1.7)
    m_flame_amber=mm("MF_A",(0.1,0.05,0.02),0.9,0.0,(1.0,0.65,0.10),2.3)
    for i in range(3):
        a=i*2*math.pi/3
        bpy.ops.mesh.primitive_cylinder_add(radius=0.035,depth=0.9,location=(math.cos(a)*0.30,math.sin(a)*0.30,0.38),rotation=(-0.18*math.sin(a),0.18*math.cos(a),0))
        o=bpy.context.object; o.name=f"Leg_{i}"; bv(o,0.008); o.data.materials.append(m_iron); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.40,depth=0.14,location=(0,0,0.74),vertices=32); o=bpy.context.object; o.name="Bowl"; bv(o,0.01); o.data.materials.append(m_iron); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.40,minor_radius=0.035,location=(0,0,0.81),major_segments=48,minor_segments=12); o=bpy.context.object; o.name="Rim"; bv(o,0.005); o.data.materials.append(m_iron); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    bpy.ops.mesh.primitive_ico_sphere_add(radius=1,subdivisions=2,location=(0,0,0.79)); o=bpy.context.object; o.name="Coal"; o.scale=(0.34,0.34,0.08); bv(o,0.02); o.data.materials.append(m_coal); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    # Tall center amber lick
    bpy.ops.mesh.primitive_cone_add(radius1=0.17,radius2=0.01,depth=0.38,vertices=7,location=(0,0,0.96),rotation=(0.06,-0.05,0))
    o=bpy.context.object; o.name="Flame_Center"; bv(o,0.005); o.data.materials.append(m_flame_amber); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    # Right tilted orange lick
    bpy.ops.mesh.primitive_cone_add(radius1=0.14,radius2=0.01,depth=0.28,vertices=6,location=(0.09,-0.05,0.91),rotation=(0.18,0.22,0.4))
    o=bpy.context.object; o.name="Flame_Right"; bv(o,0.005); o.data.materials.append(m_flame_orange); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    # Left tilted orange lick
    bpy.ops.mesh.primitive_cone_add(radius1=0.13,radius2=0.01,depth=0.24,vertices=6,location=(-0.08,0.06,0.89),rotation=(-0.16,-0.20,-0.5))
    o=bpy.context.object; o.name="Flame_Left"; bv(o,0.005); o.data.materials.append(m_flame_orange); c.objects.link(o); bpy.context.collection.objects.unlink(o)
def bc(c):
    m_base=mm("MO",(0.05,0.04,0.07),0.9); m_cryst=mm("MC",(0.24,0.06,0.55),0.14,0.0,(0.48,0.10,0.95),1.25)
    bpy.ops.mesh.primitive_ico_sphere_add(radius=1,subdivisions=2,location=(0,0,0.11)); o=bpy.context.object; o.name="Base"; o.scale=(0.85,0.75,0.24); bv(o,0.03); o.data.materials.append(m_base); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    for i in range(5):
        d = 0.85 + (i % 3) * 0.15
        a = i * 2 * math.pi / 5 + 0.3
        tx, ty = math.sin(a) * 0.20, math.cos(a) * 0.20
        z_center = 0.14 + d * 0.42
        rot_x = 0.24 * math.sin(i * 1.4)
        rot_y = 0.24 * math.cos(i * 1.4)
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.14, radius2=0.015, depth=d, location=(tx, ty, z_center), rotation=(rot_x, rot_y, a))
        o=bpy.context.object; o.name=f"CrystalSpire_{i}"; bv(o,0.008); o.data.materials.append(m_cryst); c.objects.link(o); bpy.context.collection.objects.unlink(o)
def bs(c):
    m_stone=mm("MS",(0.28,0.26,0.25),0.8); m_cross=mm("MX",(0.38,0.35,0.34),0.8)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,0.09)); o=bpy.context.object; o.name="Plinth"; o.scale=(1.20,1.75,0.18); bv(o); o.data.materials.append(m_stone); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,0.40)); o=bpy.context.object; o.name="Coffin"; o.scale=(0.96,1.50,0.44); bv(o); o.data.materials.append(m_stone); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,0.69)); o=bpy.context.object; o.name="Lid"; o.scale=(1.04,1.58,0.14); bv(o); o.data.materials.append(m_stone); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0.22,0.78)); o=bpy.context.object; o.name="CrossSpine"; o.scale=(0.14,1.15,0.06); bv(o,0.008); o.data.materials.append(m_cross); c.objects.link(o); bpy.context.collection.objects.unlink(o)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0.22,0.78)); o=bpy.context.object; o.name="CrossBar"; o.scale=(0.58,0.14,0.06); bv(o,0.008); o.data.materials.append(m_cross); c.objects.link(o); bpy.context.collection.objects.unlink(o)
for name,builder in [("Col_Pillar",bp),("Col_Brazier",bb),("Col_Crystal",bc),("Col_Sarcophagus",bs)]:
    col=bpy.data.collections.new(name); scn.collection.children.link(col); cols[name]=col; builder(col); col.hide_render=False
props=[("Col_Pillar","prop_pillar.png",(64,112),2.35,0.88),("Col_Brazier","prop_brazier.png",(64,80),1.7,0.58),("Col_Crystal","prop_crystal.png",(64,84),1.85,0.52),("Col_Sarcophagus","prop_sarcophagus.png",(80,96),2.35,0.45)]
for name,fname,res,ortho,ctz in props:
    a=cols[name]
    for c in cols.values(): c.hide_render=(c!=a)
    tgt.location.z=ctz; cam.data.ortho_scale=ortho; scn.render.resolution_x=res[0]; scn.render.resolution_y=res[1]; scn.render.filepath=os.path.join(OUT,fname); bpy.ops.render.render(write_still=True)
for c in cols.values(): c.hide_render=False
for (name,_,_,_,_),x in zip(props,[-2.4,-0.8,0.8,2.5]):
    for o in cols[name].objects: o.location.x+=x
bpy.ops.wm.save_as_mainfile(filepath=BLEND); print("DONE_PROPS")