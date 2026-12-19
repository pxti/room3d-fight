"""Blender builder for THE KOTELTANCOS (Round 9 Colosseum miniboss).

Run headless:
  blender -b -P tools/blender_koteltancos.py -- vendor/models/koteltancos.glb progress/koteltancos/model-turnaround.png

The model is exported as rigid named parts (K_pelvis, K_torso, ...), each whose origin is the
matching makeCharacter() pivot in the game rig, so the existing butterfly/keyframe pose system
drives it with no retargeting. Geometry is authored relative to each pivot; the object location
is the assembled pivot position for preview/export and is reset to 0 when attaching in Three.js.
"""

import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix, Euler

argv = sys.argv
args = argv[argv.index("--") + 1:] if "--" in argv else []
OUT_GLB = args[0] if len(args) > 0 else "vendor/models/koteltancos.glb"
OUT_PNG = args[1] if len(args) > 1 else "progress/koteltancos/model-turnaround.png"

# ----------------------------------------------------------------------------
# scene reset
# ----------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# ----------------------------------------------------------------------------
# materials
# ----------------------------------------------------------------------------
def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hex_lin(h):
    h = h.lstrip('#')
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), 1.0)

def make_mat(name, hexcol, rough=0.65, metal=0.0, alpha=1.0, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    col = hex_lin(hexcol)
    bsdf.inputs["Base Color"].default_value = col
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    elif "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = spec
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = 'DITHERED'
        except Exception:
            try:
                m.blend_method = 'BLEND'
            except Exception:
                pass
    m.diffuse_color = (col[0], col[1], col[2], alpha)
    return m

MAT = {
    "Skin":       make_mat("K_Skin",       "#eeb58a", 0.62),
    "SkinShade":  make_mat("K_SkinShade",  "#d7956c", 0.66),
    "SkinDark":   make_mat("K_SkinDark",   "#b87854", 0.7),
    "Hair":       make_mat("K_Hair",       "#482b18", 0.78, spec=0.35),
    "HairLight":  make_mat("K_HairLight",  "#5c3820", 0.76, spec=0.35),
    "Shirt":      make_mat("K_Shirt",      "#b02b25", 0.88, spec=0.3),
    "ShirtDk":    make_mat("K_ShirtDark",  "#821f1c", 0.9, spec=0.28),
    "Jeans":      make_mat("K_Jeans",      "#29436e", 0.9, spec=0.25),
    "JeansDk":    make_mat("K_JeansDark",  "#1d3154", 0.92, spec=0.22),
    "Shoe":       make_mat("K_Shoe",       "#4a352b", 0.7),
    "ShoeDk":     make_mat("K_ShoeDark",   "#2e221d", 0.72),
    "Sole":       make_mat("K_Sole",       "#d8d0c1", 0.78),
    "Lace":       make_mat("K_Lace",       "#e6dfd2", 0.8),
    "Belt":       make_mat("K_Belt",       "#2a1d17", 0.55),
    "Buckle":     make_mat("K_Buckle",     "#c8b06a", 0.3, 0.85),
    "Frame":      make_mat("K_GlassesFrame", "#07070a", 0.42, 0.0, spec=0.45),
    "Lens":       make_mat("K_GlassesLens",  "#d8e2ec", 0.08, 0.0, alpha=0.34, spec=0.9),
    "EyeWhite":   make_mat("K_EyeWhite",   "#f5f1e8", 0.35),
    "Pupil":      make_mat("K_Pupil",      "#1a120d", 0.32),
    "Mouth":      make_mat("K_Mouth",      "#5a2a25", 0.6),
}

# ----------------------------------------------------------------------------
# geometry helpers (all built in pivot-local coordinates; front = +Y, up = +Z)
# ----------------------------------------------------------------------------
PARTS = {}   # name -> list of mesh objects

def part_add(name, obj, mat=None, smooth=True):
    if mat is not None:
        obj.data.materials.append(MAT[mat] if isinstance(mat, str) else mat)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    PARTS.setdefault(name, []).append(obj)
    return obj

def ellipsoid(part, mat, center, radii, rot=(0, 0, 0), seg=24, rings=16, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    mat_scale = Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0))
    mat_rot = Euler(rot, 'XYZ').to_matrix().to_4x4()
    mat_trans = Matrix.Translation(Vector(center))
    bmesh.ops.transform(bm, matrix=mat_trans @ mat_rot @ mat_scale, verts=bm.verts)
    me = bpy.data.meshes.new(part + "_m")
    bm.to_mesh(me); bm.free()
    obj = bpy.data.objects.new(part + "_o", me)
    bpy.context.collection.objects.link(obj)
    return part_add(part, obj, mat, smooth)

def loft(part, mat, rings, seg=28, cap=True, smooth=True, name=None):
    """rings: list of (z, rx, ry, cx, cy) ordered bottom->top or top->bottom."""
    bm = bmesh.new()
    rows = []
    n = len(rings)
    for (z, rx, ry, cx, cy) in rings:
        row = []
        for i in range(seg):
            a = 2.0 * math.pi * i / seg
            x = cx + math.cos(a) * rx
            y = cy + math.sin(a) * ry
            row.append(bm.verts.new((x, y, z)))
        rows.append(row)
    for r in range(n - 1):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((rows[r][i], rows[r][j], rows[r + 1][j], rows[r + 1][i]))
    if cap:
        try: bm.faces.new(tuple(reversed(rows[0])))
        except Exception: pass
        try: bm.faces.new(tuple(rows[-1]))
        except Exception: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new((name or part) + "_m")
    bm.to_mesh(me); bm.free()
    obj = bpy.data.objects.new((name or part) + "_o", me)
    bpy.context.collection.objects.link(obj)
    return part_add(part, obj, mat, smooth)

def subsurf(obj, levels=1):
    mod = obj.modifiers.new(name="Subsurf", type='SUBSURF')
    mod.levels = levels
    mod.render_levels = levels
    apply_mods(obj)
    return obj

def bevel(obj, width=0.004, segments=2, weighted=True):
    mod = obj.modifiers.new(name="Bevel", type='BEVEL')
    mod.width = width
    mod.segments = segments
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(35)
    if weighted:
        wn = obj.modifiers.new(name="WeightedNormal", type='WEIGHTED_NORMAL')
        wn.keep_sharp = True
    apply_mods(obj)
    return obj

def apply_mods(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for m in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as e:
            print("modifier apply failed", m.name, e)
    obj.select_set(False)

def rounded_box(part, mat, center, size, rot=(0, 0, 0), bevel_width=0.004, seg=2, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    mat_scale = Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    bmesh.ops.transform(bm, matrix=mat_scale, verts=bm.verts)
    me = bpy.data.meshes.new(part + "_box")
    bm.to_mesh(me); bm.free()
    obj = bpy.data.objects.new(part + "_box", me)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(center)
    obj.rotation_euler = Euler(rot, 'XYZ')
    if bevel_width > 0:
        # apply transform first so bevel width is in world/local units
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        obj.select_set(False)
        bevel(obj, bevel_width, seg, False)
        # apply rotation to mesh so geometry stays in part-local coords and object has no transform
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        obj.select_set(False)
    else:
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        obj.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    obj.select_set(False)
    return part_add(part, obj, mat, smooth)

def torus(part, mat, center, major, minor, rot=(0, 0, 0), scale=(1, 1, 1), seg=28, mseg=10):
    bm = bmesh.new()
    # build torus in XY plane (ring around Z)
    rings = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        row = []
        for j in range(mseg):
            b = 2 * math.pi * j / mseg
            r = major + minor * math.cos(b)
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, minor * math.sin(b))))
        rings.append(row)
    for i in range(seg):
        for j in range(mseg):
            ni = (i + 1) % seg; nj = (j + 1) % mseg
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = Matrix.Translation(Vector(center)) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    me = bpy.data.meshes.new(part + "_tor")
    bm.to_mesh(me); bm.free()
    obj = bpy.data.objects.new(part + "_tor", me)
    bpy.context.collection.objects.link(obj)
    return part_add(part, obj, mat, True)

def cylinder_between(part, mat, p0, p1, radius, seg=12, r1=None, smooth=True):
    p0 = Vector(p0); p1 = Vector(p1)
    d = p1 - p0
    length = d.length
    if length < 1e-6:
        return None
    bm = bmesh.new()
    # create along Z from 0 to length
    r1 = radius if r1 is None else r1
    ring0 = []; ring1 = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        ring0.append(bm.verts.new((math.cos(a) * radius, math.sin(a) * radius, 0)))
        ring1.append(bm.verts.new((math.cos(a) * r1, math.sin(a) * r1, length)))
    for i in range(seg):
        j = (i + 1) % seg
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    try: bm.faces.new(tuple(reversed(ring0)))
    except Exception: pass
    try: bm.faces.new(tuple(ring1))
    except Exception: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # rotate Z to d
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    m = Matrix.Translation(p0) @ q.to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    me = bpy.data.meshes.new(part + "_cyl")
    bm.to_mesh(me); bm.free()
    obj = bpy.data.objects.new(part + "_cyl", me)
    bpy.context.collection.objects.link(obj)
    return part_add(part, obj, mat, smooth)

def rounded_rect_points(cx, cz, w, h, r, seg=6):
    """2D rounded rect boundary in XZ plane as list of (x,z)."""
    r = min(r, w * 0.5 - 1e-4, h * 0.5 - 1e-4)
    pts = []
    corners = [
        (cx + w / 2 - r, cz + h / 2 - r, 0.0),
        (cx - w / 2 + r, cz + h / 2 - r, math.pi * 0.5),
        (cx - w / 2 + r, cz - h / 2 + r, math.pi),
        (cx + w / 2 - r, cz - h / 2 + r, math.pi * 1.5),
    ]
    for (ccx, ccz, a0) in corners:
        for i in range(seg + 1):
            a = a0 + (math.pi * 0.5) * i / seg
            pts.append((ccx + math.cos(a) * r, ccz + math.sin(a) * r))
    return pts

def rounded_slab_xz(part, mat, center, w, h, corner_r, thickness, smooth=False):
    """Flat rounded-rectangle slab in XZ plane (normal +Y), extruded thickness along Y."""
    cx, cy, cz = center
    pts = rounded_rect_points(0.0, 0.0, w, h, corner_r, 6)
    bm = bmesh.new()
    front = [bm.verts.new((cx + x, cy + thickness * 0.5, cz + z)) for (x, z) in pts]
    back = [bm.verts.new((cx + x, cy - thickness * 0.5, cz + z)) for (x, z) in pts]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], front[j], back[j], back[i]))
    try: bm.faces.new(tuple(front))
    except Exception: pass
    try: bm.faces.new(tuple(reversed(back)))
    except Exception: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(part + "_slab")
    bm.to_mesh(me); bm.free()
    obj = bpy.data.objects.new(part + "_slab", me)
    bpy.context.collection.objects.link(obj)
    return part_add(part, obj, mat, smooth)

def join_part(part, pivot, extra_smooth=True):
    objs = PARTS.get(part, [])
    if not objs:
        return None
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = part
    obj.data.name = part + "_mesh"
    # clean up transforms: geometry is pivot-local, object sits at assembled pivot for preview/export
    # make sure object transform is identity before setting location
    obj.rotation_euler = (0, 0, 0)
    obj.scale = (1, 1, 1)
    obj.location = Vector(pivot)
    bpy.ops.object.select_all(action='DESELECT')
    return obj

# ----------------------------------------------------------------------------
# assembled pivot positions (Blender: X right, Y back->front? front = +Y, Z up)
# converted from game rig: x_b = x_g, y_b = -z_g, z_b = y_g
# ----------------------------------------------------------------------------
HIP = 0.88; TORSO_Y = HIP + 0.10; HEAD_Y = TORSO_Y + 0.655; NECK_Y = TORSO_Y + 0.522
PIV = {
    "K_pelvis": (0, 0, HIP),
    "K_torso": (0, 0, TORSO_Y),
    "K_neck": (0, 0, NECK_Y),
    "K_head": (0, 0, HEAD_Y),
    "K_armL": (0.214, 0, TORSO_Y + 0.418),
    "K_armR": (-0.214, 0, TORSO_Y + 0.418),
    "K_forearmL": (0.214, 0, TORSO_Y + 0.418 - 0.30),
    "K_forearmR": (-0.214, 0, TORSO_Y + 0.418 - 0.30),
    "K_handL": (0.214, 0, TORSO_Y + 0.418 - 0.30 - 0.285),
    "K_handR": (-0.214, 0, TORSO_Y + 0.418 - 0.30 - 0.285),
    "K_thighL": (0.098, 0, HIP),
    "K_thighR": (-0.098, 0, HIP),
    "K_kneeL": (0.098, 0, HIP - 0.43),
    "K_kneeR": (-0.098, 0, HIP - 0.43),
}

# ============================================================================
# PELVIS (jeans, seam + pockets)
# ============================================================================
loft("K_pelvis", "Jeans", [
    (-0.095, 0.118, 0.094, 0.0, 0.002),
    (-0.080, 0.155, 0.112, 0.0, 0.003),
    (-0.050, 0.178, 0.126, 0.0, 0.004),
    (-0.010, 0.183, 0.130, 0.0, 0.004),
    (0.045, 0.177, 0.124, 0.0, 0.003),
    (0.095, 0.168, 0.116, 0.0, 0.002),
    (0.132, 0.156, 0.106, 0.0, 0.001),
], seg=30, name="K_pelvis_loft")
# belt band at waist
torus("K_pelvis", "Belt", (0.0, 0.0, 0.105), 0.165, 0.016, rot=(0, 0, 0), scale=(1.0, 0.72, 1.05))
rounded_box("K_pelvis", "Buckle", (0.0, 0.118, 0.105), (0.046, 0.014, 0.030), bevel_width=0.004)
# fly seam + pocket seams (subtle dark jeans)
rounded_box("K_pelvis", "JeansDk", (0.0, 0.125, 0.040), (0.006, 0.007, 0.090), bevel_width=0.002)
for sx in (-1, 1):
    rounded_box("K_pelvis", "JeansDk", (sx * 0.088, 0.116, 0.070), (0.058, 0.007, 0.006),
                rot=(0, 0, 0), bevel_width=0.002)

# ============================================================================
# TORSO (red long-sleeve shirt, belly, collar, hem)
# ============================================================================
loft("K_torso", "Shirt", [
    (-0.005, 0.170, 0.122, 0.0, 0.006),
    (0.015, 0.181, 0.132, 0.0, 0.008),
    (0.055, 0.190, 0.144, 0.0, 0.011),
    (0.110, 0.199, 0.158, 0.0, 0.016),
    (0.170, 0.205, 0.166, 0.0, 0.018),
    (0.235, 0.202, 0.162, 0.0, 0.014),
    (0.300, 0.191, 0.146, 0.0, 0.008),
    (0.365, 0.180, 0.128, 0.0, 0.002),
    (0.425, 0.173, 0.118, 0.0, 0.000),
    (0.475, 0.153, 0.106, 0.0, 0.000),
    (0.505, 0.112, 0.086, 0.0, 0.000),
    (0.528, 0.066, 0.060, 0.0, 0.000),
], seg=32, name="K_torso_loft")
# bottom hem band (slightly darker red)
loft("K_torso", "ShirtDk", [
    (-0.012, 0.168, 0.119, 0.0, 0.006),
    (-0.004, 0.181, 0.130, 0.0, 0.007),
    (0.018, 0.184, 0.134, 0.0, 0.008),
    (0.034, 0.181, 0.131, 0.0, 0.008),
], seg=32, name="K_torso_hem")
# collar ring
torus("K_torso", "ShirtDk", (0.0, 0.010, 0.519), 0.084, 0.020, rot=(0, 0, 0), scale=(1.0, 0.90, 0.95))
# subtle chest/placket shadow seam
rounded_box("K_torso", "ShirtDk", (0.0, 0.158, 0.435), (0.010, 0.010, 0.095), bevel_width=0.003)
# shirt crease bands near belly sides (very subtle fabric folds)
for sx in (-1, 1):
    torus("K_torso", "ShirtDk", (sx * 0.185, 0.012, 0.145), 0.028, 0.006, rot=(math.radians(90), 0, 0), scale=(0.55, 1.0, 2.0))

# ============================================================================
# NECK
# ============================================================================
loft("K_neck", "Skin", [
    (-0.025, 0.061, 0.058, 0.0, 0.004),
    (-0.005, 0.060, 0.058, 0.0, 0.004),
    (0.030, 0.057, 0.056, 0.0, 0.004),
    (0.068, 0.058, 0.058, 0.0, 0.005),
], seg=20, name="K_neck_loft")

# ============================================================================
# ARMS (red sleeves, shoulder caps, cuffs)
# ============================================================================
for side, sx in (("L", 1), ("R", -1)):
    part = "K_arm" + side
    loft(part, "Shirt", [
        (-0.308, 0.070, 0.071, 0.0, 0.0),
        (-0.285, 0.076, 0.078, 0.0, 0.0),
        (-0.230, 0.081, 0.083, 0.0, 0.0),
        (-0.150, 0.086, 0.088, 0.0, 0.0),
        (-0.065, 0.091, 0.094, 0.0, 0.0),
        (-0.010, 0.094, 0.097, 0.0, 0.0),
        (0.026, 0.086, 0.089, 0.0, 0.0),
        (0.048, 0.062, 0.066, 0.0, 0.0),
        (0.062, 0.030, 0.034, 0.0, 0.0),
    ], seg=24, name=part + "_loft")
    # soft rounded shoulder cap
    ellipsoid(part, "Shirt", (0.0, 0.0, 0.005), (0.092, 0.097, 0.086), seg=22, rings=12)
    # sleeve seam
    torus(part, "ShirtDk", (0.0, 0.0, -0.283), 0.072, 0.008, rot=(0, 0, 0), scale=(1.0, 1.0, 1.0))
    # forearm
    fpart = "K_forearm" + side
    loft(fpart, "Shirt", [
        (-0.286, 0.056, 0.055, 0.0, 0.0),
        (-0.268, 0.063, 0.062, 0.0, 0.0),
        (-0.210, 0.067, 0.067, 0.0, 0.0),
        (-0.130, 0.072, 0.073, 0.0, 0.0),
        (-0.050, 0.077, 0.078, 0.0, 0.0),
        (0.010, 0.079, 0.080, 0.0, 0.0),
        (0.034, 0.058, 0.060, 0.0, 0.0),
    ], seg=24, name=fpart + "_loft")
    ellipsoid(fpart, "Shirt", (0.0, 0.0, 0.0), (0.078, 0.080, 0.072), seg=20, rings=12)
    # dark ribbed wrist cuff
    loft(fpart, "ShirtDk", [
        (-0.292, 0.057, 0.056, 0.0, 0.0),
        (-0.280, 0.065, 0.064, 0.0, 0.0),
        (-0.252, 0.070, 0.069, 0.0, 0.0),
        (-0.235, 0.067, 0.066, 0.0, 0.0),
    ], seg=24, name=fpart + "_cuff")
    # hand (skin, rounded gripping fist with knuckles + thumb)
    hpart = "K_hand" + side
    hx = sx
    ellipsoid(hpart, "Skin", (0.0, 0.012, -0.064), (0.053, 0.041, 0.065), seg=18, rings=12)
    # wrist blend
    ellipsoid(hpart, "Skin", (0.0, 0.006, -0.018), (0.044, 0.039, 0.032), seg=16, rings=10)
    # curled fingers across the front
    for k in range(4):
        fx = (-0.035 + k * 0.0235)
        fz = -0.089 - 0.004 * math.sin(k * 1.2)
        ellipsoid(hpart, "Skin", (fx, 0.045, fz), (0.0145, 0.020, 0.022), rot=(0.25, 0, 0), seg=12, rings=8)
    # thumb wrapping front/inside
    ellipsoid(hpart, "Skin", (-sx * 0.040, 0.036, -0.046), (0.019, 0.023, 0.034),
              rot=(0.35, sx * 0.45, sx * -0.25), seg=12, rings=8)
    # knuckle hint
    ellipsoid(hpart, "SkinShade", (0.0, -0.031, -0.060), (0.036, 0.008, 0.050), seg=14, rings=8)

# ============================================================================
# LEGS (jeans thighs + shins + sneakers)
# ============================================================================
for side, sx in (("L", 1), ("R", -1)):
    tpart = "K_thigh" + side
    loft(tpart, "Jeans", [
        (-0.438, 0.075, 0.077, 0.0, 0.0),
        (-0.405, 0.081, 0.083, 0.0, 0.0),
        (-0.330, 0.088, 0.091, 0.0, 0.0),
        (-0.230, 0.095, 0.099, 0.0, 0.0),
        (-0.130, 0.101, 0.105, 0.0, 0.0),
        (-0.045, 0.103, 0.108, 0.0, 0.0),
        (0.020, 0.098, 0.102, 0.0, 0.0),
        (0.048, 0.058, 0.060, 0.0, 0.0),
    ], seg=24, name=tpart + "_loft")
    # side outseam hint
    rounded_box(tpart, "JeansDk", (sx * 0.096, 0.002, -0.205), (0.005, 0.007, 0.310), bevel_width=0.002)
    # knee / lower leg
    kpart = "K_knee" + side
    loft(kpart, "Jeans", [
        (-0.348, 0.060, 0.062, 0.0, 0.0),
        (-0.326, 0.066, 0.068, 0.0, 0.0),
        (-0.250, 0.070, 0.073, 0.0, 0.0),
        (-0.150, 0.076, 0.079, 0.0, 0.0),
        (-0.060, 0.082, 0.085, 0.0, 0.0),
        (0.010, 0.084, 0.087, 0.0, 0.0),
        (0.038, 0.052, 0.055, 0.0, 0.0),
    ], seg=24, name=kpart + "_loft")
    # jeans cuff ring
    torus(kpart, "JeansDk", (0.0, 0.0, -0.342), 0.061, 0.009, rot=(0, 0, 0), scale=(1.0, 1.02, 0.8))
    # sneaker upper
    ellipsoid(kpart, "Shoe", (0.0, 0.070, -0.382), (0.066, 0.148, 0.061), seg=24, rings=14)
    ellipsoid(kpart, "ShoeDk", (0.0, 0.155, -0.379), (0.060, 0.063, 0.050), seg=20, rings=12)   # toe cap
    ellipsoid(kpart, "ShoeDk", (0.0, -0.030, -0.340), (0.060, 0.060, 0.055), seg=18, rings=10) # heel collar
    # sole (slightly exaggerated sneaker sole)
    ellipsoid(kpart, "Sole", (0.0, 0.068, -0.431), (0.071, 0.160, 0.019), seg=24, rings=10)
    ellipsoid(kpart, "ShoeDk", (0.0, 0.068, -0.420), (0.072, 0.158, 0.012), seg=24, rings=10)
    # laces (three small rounded bands on instep)
    for i in range(3):
        yy = 0.070 + i * 0.032
        zz = -0.344 - i * 0.006
        rounded_box(kpart, "Lace", (0.0, yy, zz), (0.070, 0.012, 0.009),
                    rot=(math.radians(32 + i * 5), 0, 0), bevel_width=0.003)
    # side stripe
    for s2 in (-1, 1):
        ellipsoid(kpart, "Lace", (s2 * 0.064, 0.060, -0.382), (0.008, 0.085, 0.014), seg=12, rings=6)

# ============================================================================
# HEAD (dad face, hair, glasses, moustache/goatee, eyes, nose, ears)
# ============================================================================
# skull (loft, face front +Y)
loft("K_head", "Skin", [
    (-0.104, 0.042, 0.045, 0.0, 0.012),
    (-0.086, 0.072, 0.075, 0.0, 0.011),
    (-0.050, 0.094, 0.093, 0.0, 0.007),
    (-0.010, 0.105, 0.103, 0.0, 0.003),
    (0.030, 0.108, 0.106, 0.0, 0.000),
    (0.072, 0.104, 0.103, 0.0, 0.000),
    (0.112, 0.094, 0.096, 0.0, -0.002),
    (0.148, 0.072, 0.075, 0.0, -0.004),
    (0.168, 0.030, 0.034, 0.0, -0.004),
], seg=32, name="K_head_skull")
subsurf(bpy.data.objects.get("K_head_skull_o") or PARTS["K_head"][-1], 1)

# ears + inner ear
for sx in (-1, 1):
    ellipsoid("K_head", "Skin", (sx * 0.108, 0.004, 0.012), (0.017, 0.025, 0.035),
              rot=(0, 0, sx * -0.18), seg=16, rings=10)
    ellipsoid("K_head", "SkinShade", (sx * 0.116, 0.012, 0.012), (0.007, 0.014, 0.023),
              rot=(0, 0, sx * -0.18), seg=12, rings=8)

# cheeks / smile pads
for sx in (-1, 1):
    ellipsoid("K_head", "Skin", (sx * 0.050, 0.089, -0.020), (0.032, 0.022, 0.025), seg=18, rings=10)
ellipsoid("K_head", "Skin", (0.0, 0.095, -0.078), (0.038, 0.026, 0.030), seg=20, rings=12)

# nose (bulbous dad nose + bridge)
ellipsoid("K_head", "Skin", (0.0, 0.114, 0.003), (0.020, 0.025, 0.022), seg=18, rings=12)
ellipsoid("K_head", "Skin", (0.0, 0.109, 0.024), (0.013, 0.017, 0.026), seg=16, rings=10)
ellipsoid("K_head", "SkinShade", (0.0, 0.122, -0.007), (0.011, 0.010, 0.008), seg=12, rings=8)
for sx in (-1, 1):
    ellipsoid("K_head", "Skin", (sx * 0.013, 0.112, -0.006), (0.008, 0.012, 0.007), seg=12, rings=8)

# eyes (behind the lenses)
for sx in (-1, 1):
    ex = sx * 0.042
    ellipsoid("K_head", "EyeWhite", (ex, 0.093, 0.020), (0.021, 0.009, 0.013), seg=18, rings=10)
    ellipsoid("K_head", "Pupil", (ex - sx * 0.002, 0.101, 0.019), (0.0085, 0.004, 0.0085), seg=14, rings=8)
    ellipsoid("K_head", "EyeWhite", (ex - sx * 0.004, 0.104, 0.022), (0.0024, 0.002, 0.0024), seg=8, rings=6)
    # upper eyelid / lash line
    ellipsoid("K_head", "SkinShade", (ex, 0.096, 0.032), (0.022, 0.007, 0.0045), seg=14, rings=6)
    # thick brown eyebrows just above frames
    ellipsoid("K_head", "Hair", (sx * 0.044, 0.098, 0.062), (0.029, 0.008, 0.0075),
              rot=(0, sx * 0.10, sx * 0.08), seg=16, rings=8)

# glasses: thick black rounded rectangular frames, bridge, temple arms, pale lenses
GC_Y = 0.113
GC_Z = 0.020
LENS_X = 0.0455
LENS_W = 0.072
LENS_H = 0.048
OUT_W = 0.090
OUT_H = 0.064
BAR = 0.0105
for sx in (-1, 1):
    cx = sx * LENS_X
    # top / bottom bars
    rounded_box("K_head", "Frame", (cx, GC_Y, GC_Z + OUT_H * 0.5 - BAR * 0.5), (OUT_W, 0.014, BAR), bevel_width=0.0035)
    rounded_box("K_head", "Frame", (cx, GC_Y, GC_Z - OUT_H * 0.5 + BAR * 0.5), (OUT_W, 0.014, BAR), bevel_width=0.0035)
    # side bars
    rounded_box("K_head", "Frame", (cx - OUT_W * 0.5 + BAR * 0.5, GC_Y, GC_Z), (BAR, 0.014, OUT_H - BAR * 0.6), bevel_width=0.0035)
    rounded_box("K_head", "Frame", (cx + OUT_W * 0.5 - BAR * 0.5, GC_Y, GC_Z), (BAR, 0.014, OUT_H - BAR * 0.6), bevel_width=0.0035)
    # lens
    rounded_slab_xz("K_head", "Lens", (cx, GC_Y - 0.002, GC_Z), LENS_W, LENS_H, 0.014, 0.0028)
    # temple arm: from outer frame to ear
    p0 = (cx + sx * (OUT_W * 0.5 - 0.002), GC_Y - 0.004, GC_Z + 0.018)
    p1 = (sx * 0.104, 0.004, GC_Z + 0.008)
    cylinder_between("K_head", "Frame", p0, p1, 0.0045, seg=10)
    # hinge detail
    ellipsoid("K_head", "Frame", (p0[0], p0[1] + 0.001, p0[2]), (0.0065, 0.0065, 0.0065), seg=10, rings=6)
# bridge
rounded_box("K_head", "Frame", (0.0, GC_Y + 0.001, GC_Z + 0.022), (0.024, 0.013, 0.010), bevel_width=0.0035)
# nose pads (subtle)
for sx in (-1, 1):
    ellipsoid("K_head", "Frame", (sx * 0.010, 0.104, 0.014), (0.005, 0.004, 0.006), seg=8, rings=6)

# mouth (subtle friendly line under moustache)
ellipsoid("K_head", "Mouth", (0.0, 0.105, -0.052), (0.026, 0.007, 0.0045), seg=14, rings=8)
for sx in (-1, 1):
    ellipsoid("K_head", "Mouth", (sx * 0.023, 0.102, -0.049), (0.010, 0.006, 0.004), rot=(0, 0, sx * 0.28), seg=10, rings=6)

# moustache + circle beard / goatee (brown, like the sketch)
for sx in (-1, 1):
    # moustache lobes sweeping outward/down
    ellipsoid("K_head", "Hair", (sx * 0.026, 0.112, -0.032), (0.033, 0.020, 0.015),
              rot=(0.0, sx * -0.26, 0.0), seg=18, rings=10)
    ellipsoid("K_head", "HairLight", (sx * 0.052, 0.105, -0.041), (0.019, 0.017, 0.014),
              rot=(0.0, sx * -0.45, 0.0), seg=14, rings=8)
    # side connectors from moustache corners down to chin
    ellipsoid("K_head", "Hair", (sx * 0.034, 0.103, -0.064), (0.012, 0.018, 0.030),
              rot=(0.0, sx * 0.12, sx * -0.10), seg=14, rings=8)
# chin beard / goatee mass
ellipsoid("K_head", "Hair", (0.0, 0.100, -0.082), (0.043, 0.030, 0.036), seg=24, rings=14)
ellipsoid("K_head", "Hair", (0.0, 0.093, -0.104), (0.036, 0.027, 0.025), seg=20, rings=12)
ellipsoid("K_head", "HairLight", (0.0, 0.109, -0.096), (0.015, 0.012, 0.022), seg=14, rings=8)
# soul patch under lip
ellipsoid("K_head", "Hair", (0.0, 0.110, -0.060), (0.010, 0.010, 0.013), seg=12, rings=8)

# hair: brown short quiff + sideburns + back cap
# skull cap over top/back
ellipsoid("K_head", "Hair", (0.0, -0.030, 0.098), (0.112, 0.108, 0.096), seg=28, rings=16)
# back nape
ellipsoid("K_head", "Hair", (0.0, -0.068, 0.050), (0.098, 0.064, 0.090), seg=24, rings=14)
# top/side clumps
ellipsoid("K_head", "Hair", (-0.010, 0.025, 0.155), (0.096, 0.082, 0.058), rot=(-0.22, 0, 0.05), seg=24, rings=14)
ellipsoid("K_head", "HairLight", (0.018, 0.066, 0.172), (0.066, 0.055, 0.042), rot=(-0.42, 0.12, -0.06), seg=22, rings=12)
ellipsoid("K_head", "Hair", (-0.046, 0.066, 0.166), (0.052, 0.050, 0.038), rot=(-0.46, -0.18, 0.16), seg=20, rings=12)
ellipsoid("K_head", "Hair", (0.064, 0.030, 0.142), (0.064, 0.072, 0.046), rot=(-0.1, 0.25, -0.12), seg=20, rings=12)
ellipsoid("K_head", "Hair", (-0.072, 0.028, 0.138), (0.056, 0.070, 0.044), rot=(-0.08, -0.22, 0.10), seg=20, rings=12)
# messy front fringe tufts
ellipsoid("K_head", "Hair", (-0.016, 0.091, 0.132), (0.040, 0.034, 0.024), rot=(-0.55, -0.12, 0.12), seg=18, rings=10)
ellipsoid("K_head", "HairLight", (0.038, 0.084, 0.136), (0.030, 0.030, 0.022), rot=(-0.5, 0.25, -0.15), seg=16, rings=10)
# sideburns
for sx in (-1, 1):
    ellipsoid("K_head", "Hair", (sx * 0.100, 0.038, 0.040), (0.018, 0.026, 0.046),
              rot=(0.0, 0.0, sx * -0.08), seg=16, rings=10)
    ellipsoid("K_head", "Hair", (sx * 0.096, -0.006, 0.070), (0.020, 0.042, 0.044), seg=16, rings=10)
# few darker carved strands for depth
for (sx, sy, sz, rx, ry, rz, ang) in [
    (-0.030, 0.074, 0.185, 0.030, 0.022, 0.018, -0.5),
    (0.030, 0.060, 0.186, 0.028, 0.022, 0.016, -0.45),
    (0.060, 0.010, 0.168, 0.032, 0.030, 0.016, -0.2),
]:
    ellipsoid("K_head", "Hair", (sx, sy, sz), (rx, ry, rz), rot=(ang, 0.1, 0), seg=14, rings=8)

# join everything into named parts with pivot origins
part_objs = []
for name, piv in PIV.items():
    ob = join_part(name, piv)
    if ob:
        part_objs.append(ob)

# shade smooth all polygons on parts (except lens may be flat; smooth won't hurt)
for ob in part_objs:
    for p in ob.data.polygons:
        p.use_smooth = True

# keep lens material transparent + double-sided in export
for m in bpy.data.materials:
    if m.name.startswith("K_GlassesLens"):
        m.use_backface_culling = False
        m.show_transparent_back = True

# ----------------------------------------------------------------------------
# export GLB
# ----------------------------------------------------------------------------
os.makedirs(os.path.dirname(os.path.abspath(OUT_GLB)) or ".", exist_ok=True)
bpy.ops.object.select_all(action='DESELECT')
for ob in part_objs:
    ob.select_set(True)
bpy.context.view_layer.objects.active = part_objs[0]
bpy.ops.export_scene.gltf(
    filepath=os.path.abspath(OUT_GLB),
    export_format='GLB',
    use_selection=True,
    export_apply=False,
    export_yup=True,
    export_materials='EXPORT',
    export_cameras=False,
    export_lights=False,
    export_extras=False,
    export_texcoords=True,
    export_normals=True,
)
print("EXPORTED", OUT_GLB, "tris:", sum(len(o.data.loop_triangles) if o.data.loop_triangles else 0 for o in part_objs))

# ----------------------------------------------------------------------------
# preview render (3/4 turnaround sheet) — uses objects already assembled in place
# ----------------------------------------------------------------------------
if OUT_PNG:
    try:
        os.makedirs(os.path.dirname(os.path.abspath(OUT_PNG)) or ".", exist_ok=True)
        # world
        world = bpy.data.worlds.new("PreviewWorld"); scene.world = world
        world.use_nodes = True
        bg = world.node_tree.nodes.get("Background")
        bg.inputs[0].default_value = (0.055, 0.07, 0.11, 1.0)
        bg.inputs[1].default_value = 0.75
        # camera
        cam_data = bpy.data.cameras.new("PreviewCam"); cam = bpy.data.objects.new("PreviewCam", cam_data)
        bpy.context.collection.objects.link(cam); scene.camera = cam
        cam_data.lens = 70
        cam.location = (2.25, 4.7, 1.75)
        target = Vector((0.0, 0.0, 1.05))
        direction = target - cam.location
        cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        # lights
        def add_area(name, loc, energy, size, color=(1, 1, 1)):
            ld = bpy.data.lights.new(name, type='AREA'); ld.energy = energy; ld.size = size; ld.color = color
            lo = bpy.data.objects.new(name, ld); bpy.context.collection.objects.link(lo); lo.location = loc
            d = Vector((0, 0, 1.05)) - lo.location
            lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
            return lo
        add_area("key", (2.4, 3.2, 3.2), 420, 2.0, (1.0, 0.94, 0.86))
        add_area("fill", (-3.0, 2.5, 2.0), 180, 2.6, (0.78, 0.86, 1.0))
        add_area("rim", (0.0, -3.2, 2.8), 380, 2.0, (0.65, 0.85, 1.0))
        # floor plane
        bpy.ops.mesh.primitive_plane_add(size=10, location=(0, 0, 0))
        plane = bpy.context.active_object; plane.name = "PreviewFloor"
        fm = make_mat("PreviewFloorMat", "#1b2230", 0.8)
        plane.data.materials.append(fm)
        # render settings
        try: scene.render.engine = 'BLENDER_EEVEE_NEXT'
        except Exception: scene.render.engine = 'BLENDER_EEVEE'
        scene.render.resolution_x = 1100
        scene.render.resolution_y = 1200
        scene.render.resolution_percentage = 100
        scene.render.image_settings.file_format = 'PNG'
        scene.render.filepath = os.path.abspath(OUT_PNG)
        scene.view_settings.view_transform = 'Filmic' if 'Filmic' in [i.name for i in bpy.types.ColorManagedViewSettings.bl_rna.properties['view_transform'].enum_items] else scene.view_settings.view_transform
        try: scene.view_settings.view_transform = 'AgX'
        except Exception: pass
        scene.view_settings.look = 'AgX - Medium High Contrast' if scene.view_settings.view_transform == 'AgX' else scene.view_settings.look
        bpy.ops.render.render(write_still=True)
        print("RENDERED", OUT_PNG)
    except Exception as e:
        print("PREVIEW RENDER FAILED", repr(e))
