import bpy, math, os, random
OUT = r"D:\Test Game Develop\public\assets\pixel"
os.makedirs(OUT, exist_ok=True); random.seed(42)
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.engine='CYCLES'; scn.cycles.device='CPU'; scn.cycles.samples=16; scn.cycles.use_adaptive_sampling=True; scn.cycles.max_bounces=3
scn.render.resolution_x=128; scn.render.resolution_y=128; scn.render.resolution_percentage=100; scn.render.film_transparent=False
scn.render.image_settings.file_format='PNG'; scn.render.image_settings.color_mode='RGBA'

world=bpy.data.worlds.new("W"); world.use_nodes=True
bg=world.node_tree.nodes["Background"]; bg.inputs[0].default_value=(0.04,0.035,0.055,1.0); bg.inputs[1].default_value=0.7
scn.world=world

for n,e,c,r in [("Key",3.2,(1.0,0.84,0.65),(0.66,-0.38,0.44)),("Rim",1.6,(0.45,0.65,0.98),(-0.52,0.61,-2.09))]:
    l=bpy.data.lights.new(n,'SUN'); l.energy=e; l.color=c
    o=bpy.data.objects.new(n,l); o.rotation_euler=r; scn.collection.objects.link(o)

cam=bpy.data.cameras.new("Cam"); cam.type='ORTHO'; cam.ortho_scale=2.0
co=bpy.data.objects.new("Cam",cam); co.location=(0,0,5); scn.collection.objects.link(co); scn.camera=co

temp=[]
def M(n,c,r=0.65,m=0.0,em=(0,0,0),es=0.0):
    mat=bpy.data.materials.new(n); mat.use_nodes=True; bsdf=mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs['Base Color'].default_value=(*c,1.0); bsdf.inputs['Metallic'].default_value=m; bsdf.inputs['Roughness'].default_value=r
    bsdf.inputs['Emission Color'].default_value=(*em,1.0); bsdf.inputs['Emission Strength'].default_value=es
    tc=mat.node_tree.nodes.new('ShaderNodeTexCoord'); tc.object=None
    nz=mat.node_tree.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=9; nz.inputs['Detail'].default_value=4
    bp=mat.node_tree.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=0.3; bp.inputs['Distance'].default_value=0.02
    mat.node_tree.links.new(tc.outputs['Object'],nz.inputs['Vector']); mat.node_tree.links.new(nz.outputs['Fac'],bp.inputs['Height']); mat.node_tree.links.new(bp.outputs['Normal'],bsdf.inputs['Normal'])
    return mat

def B(n,loc,scl,mat,bv=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc); o=bpy.context.active_object; o.name=n; o.scale=scl
    if bv>0: mod=o.modifiers.new("Bevel",'BEVEL'); mod.width=bv; mod.segments=3
    if o.data.materials: o.data.materials[0]=mat
    else: o.data.materials.append(mat)
    temp.append(o); return o

def C():
    for o in temp: bpy.data.objects.remove(o,do_unlink=True)
    temp.clear()

for f,sc,sr,mc,em,es,sg in [
    ("tile_floor_ashen.png",(0.24,0.21,0.19),0.72,(0.07,0.06,0.06),(0,0,0),0.0,False),
    ("tile_floor_crypt.png",(0.16,0.20,0.27),0.38,(0.05,0.06,0.09),(0,0,0),0.0,False),
    ("tile_floor_rift.png",(0.11,0.09,0.16),0.45,(0.18,0.05,0.35),(0.55,0.18,0.95),2.2,False),
    ("tile_floor_sanctum.png",(0.21,0.11,0.13),0.55,(0.07,0.04,0.05),(0,0,0),0.0,True),
]:
    C(); mm=M("Mortar",mc,0.9,0.0,em,es)
    stone_mats = [M(f"Stone_{k}", tuple(min(1.0, c * k) for c in sc), sr) for k in (0.88, 1.0, 1.12)]
    B("Mortar",(0,0,-0.05),(2.2,2.2,0.06),mm,0.0)
    for row in range(4):
        for col in range(2):
            sm = stone_mats[(row * 2 + col) % 3]
            x=-0.5+col*1.0+(0.5 if row%2 else 0); y=-0.75+row*0.5
            z=random.uniform(-0.008,0.012)
            for dx in (-2,0,2):
                for dy in (-2,0,2):
                    nx,ny=x+dx,y+dy
                    if -1.6<=nx<=1.6 and -1.6<=ny<=1.6: B(f"S_{row}_{col}_{dx}_{dy}",(nx,ny,z),(0.91,0.42,0.12),sm,0.02)
    if sg: gm=M("Gold",(0.65,0.48,0.18),0.35,0.75); B("Inlay",(0,0,0.065),(2.0,0.07,0.02),gm,0.01)
    scn.render.filepath=os.path.join(OUT,f); bpy.ops.render.render(write_still=True)

C(); wm=M("WMortar",(0.05,0.04,0.06),0.9); cm=M("Cap",(0.30,0.26,0.28),0.6); bm=M("Brick",(0.16,0.14,0.18),0.7); sh=M("Shad",(0.03,0.02,0.04),0.95)
B("Mortar",(0,0,-0.05),(2.2,2.2,0.06),wm,0.0)
B("Cap",(0,0.65,0.14),(2.2,0.68,0.22),cm,0.02)
B("Shadow",(0,0.28,0.05),(2.2,0.07,0.16),sh,0.0)
for row in range(2):
    for col in range(3):
        x=-0.67+col*0.6667+(0.3333 if row%2 else 0); y=-0.72+row*0.66
        for dx in (-2,0,2):
            nx=x+dx
            if -1.6<=nx<=1.6: B(f"B_{row}_{col}_{dx}",(nx,y,0.06),(0.59,0.54,0.18),bm,0.02)
scn.render.filepath=os.path.join(OUT,"tile_wall.png"); bpy.ops.render.render(write_still=True)
print("DONE_TILES")