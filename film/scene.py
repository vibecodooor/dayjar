"""Builds the film as one Blender file.

blender -b --factory-startup --python film/scene.py -- <cache dir> <paper dir> <out.blend>
"""

import math
import struct
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rig
from rig import BEATS as B
from rig import mix, smooth, track

CACHE, PAPER, OUT = map(Path, sys.argv[sys.argv.index("--") + 1 :][:3])
FRAMES = range(B["frames"] + 1)
CUT = B["cut"]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def rgb(value, gain=1.0):
    """sRGB hex to linear."""
    c = [int(value[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(gain * (x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)


def add(name, data):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return obj


def mesh_object(name, verts, faces, material, uv=None, shade=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    if uv is not None:
        layer = mesh.uv_layers.new(name="uv")
        loops = np.empty(len(mesh.loops), int)
        mesh.loops.foreach_get("vertex_index", loops)
        layer.data.foreach_set("uv", np.asarray(uv, np.float32)[loops].ravel())
    if material:
        mesh.materials.append(material)
    if shade:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    return add(name, mesh)


def keys(target, path, frames, values):
    """Writes one linear key per frame. Nothing moves across the cut."""
    values = np.asarray(values, float)
    values = values[:, None] if values.ndim == 1 else values
    owner = target.id_data
    if owner.animation_data is None:
        owner.animation_data_create()
    if owner.animation_data.action is None:
        owner.animation_data.action = bpy.data.actions.new(owner.name)
    full = path if target == owner else f"{target.path_from_id()}.{path}"
    scalar = not hasattr(getattr(target, path), "__len__")
    frames = np.asarray(frames, float)
    linear = bpy.types.Keyframe.bl_rna.properties["interpolation"].enum_items["LINEAR"].value
    hold = bpy.types.Keyframe.bl_rna.properties["interpolation"].enum_items["CONSTANT"].value
    for i in range(values.shape[1]):
        curve = owner.animation_data.action.fcurve_ensure_for_datablock(owner, full, index=0 if scalar else i)
        curve.keyframe_points.add(len(frames))
        curve.keyframe_points.foreach_set("co", np.stack([frames, values[:, i]], 1).ravel())
        curve.keyframe_points.foreach_set("interpolation", np.where(frames == CUT - 1, hold, linear).astype(int))
        curve.update()


# Materials ------------------------------------------------------------------


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    return m, Nodes(m.node_tree)


class Nodes:
    def __init__(self, tree):
        self.tree = tree

    def __call__(self, kind, inputs=None, **settings):
        node = self.tree.nodes.new(kind)
        for key, value in settings.items():
            setattr(node, key, value)
        for key, value in (inputs or {}).items():
            socket = node.inputs[key]
            if isinstance(value, bpy.types.NodeSocket):
                self.tree.links.new(value, socket)
            elif hasattr(value, "__len__") and len(value) == 3 and socket.type == "RGBA":
                socket.default_value = (*value, 1)
            else:
                socket.default_value = value
        return node


def paper_surface(n, color, bump=0.12, translucent=0.16, scale=60.0):
    """Matte fibre paper that lets a little light through."""
    coords = n("ShaderNodeTexCoord").outputs["Object"]
    fibre = n("ShaderNodeTexNoise", {"Vector": coords, "Scale": scale, "Detail": 6.0, "Roughness": 0.62})
    normal = n("ShaderNodeBump", {"Height": fibre.outputs[0], "Strength": bump, "Distance": 0.004})
    body = n("ShaderNodeBsdfPrincipled", {"Base Color": color, "Roughness": 0.82, "Specular IOR Level": 0.25, "Normal": normal.outputs[0]})
    glow = n("ShaderNodeBsdfTranslucent", {"Color": color})
    both = n("ShaderNodeMixShader", {0: translucent, 1: body.outputs[0], 2: glow.outputs[0]})
    n("ShaderNodeOutputMaterial", {"Surface": both.outputs[0]})


# The slip tints of web/styles.css, a touch deeper so that they hold under light.
TINTS = {
    "calm": rgb("#dbe6dc"),
    "grateful": rgb("#d3e3c9"),
    "spark": rgb("#dfe2f8"),
    "proud": rgb("#f7f4ee"),
}
TENDER = rgb("#f3ddb4")

slip_materials = []
for tone, tint in TINTS.items():
    m, n = material(f"slip {tone}")
    back = n("ShaderNodeNewGeometry").outputs["Backfacing"]
    pick = n("ShaderNodeMixRGB", {0: back, 1: (0.86, 0.85, 0.82), 2: tint})
    paper_surface(n, pick.outputs[0])
    slip_materials.append(m)

note_material, n = material("first note")
image = bpy.data.images.load(str(PAPER / "paper_0001.png"))
image.source = "SEQUENCE"
written = n("ShaderNodeTexImage", {"Vector": n("ShaderNodeUVMap", uv_map="uv").outputs[0]}, image=image, interpolation="Cubic", extension="EXTEND")
written.image_user.frame_start = 1
written.image_user.frame_duration = B["foldAcross"] + 4
written.image_user.use_auto_refresh = True
soft = n("ShaderNodeMixRGB", {0: 1.0, 1: written.outputs[0], 2: (0.93, 0.92, 0.895)}, blend_type="MULTIPLY")
pick = n("ShaderNodeMixRGB", {0: n("ShaderNodeNewGeometry").outputs["Backfacing"], 1: soft.outputs[0], 2: TENDER})
paper_surface(n, pick.outputs[0], bump=0.09, translucent=0.10)

linen, n = material("linen")
coords = n("ShaderNodeTexCoord").outputs["Object"]
weave = n("ShaderNodeTexNoise", {"Vector": coords, "Scale": 26.0, "Detail": 8.0, "Roughness": 0.7})
normal = n("ShaderNodeBump", {"Height": weave.outputs[0], "Strength": 0.10, "Distance": 0.012})
body = n("ShaderNodeBsdfPrincipled", {"Base Color": rgb("#f2efea", 0.95), "Roughness": 0.78, "Specular IOR Level": 0.2, "Normal": normal.outputs[0]})
n("ShaderNodeOutputMaterial", {"Surface": body.outputs[0]})

glass, n = material("glass")
clear = n("ShaderNodeBsdfGlass", {"Color": (0.984, 0.995, 0.989), "Roughness": 0.0, "IOR": 1.46})
passing = n("ShaderNodeBsdfTransparent", {"Color": (0.982, 0.988, 0.984)})
shadow = n("ShaderNodeLightPath").outputs["Is Shadow Ray"]
surface = n("ShaderNodeMixShader", {0: shadow, 1: clear.outputs[0], 2: passing.outputs[0]})
n("ShaderNodeOutputMaterial", {"Surface": surface.outputs[0]})

cork, n = material("cork")
coords = n("ShaderNodeTexCoord").outputs["Object"]
grain = n("ShaderNodeTexNoise", {"Vector": coords, "Scale": 9.0, "Detail": 8.0, "Roughness": 0.72})
cells = n("ShaderNodeTexVoronoi", {"Vector": coords, "Scale": 21.0, "Randomness": 1.0})
ramp = n("ShaderNodeValToRGB", {0: grain.outputs[0]})
ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.33, (*rgb("#a07c50"), 1)
ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.62, (*rgb("#dcbf95"), 1)
pits = n("ShaderNodeTexNoise", {"Vector": coords, "Scale": 17.0, "Detail": 3.0, "Roughness": 0.5})
dark = n("ShaderNodeValToRGB", {0: pits.outputs[0]})
dark.color_ramp.elements[0].position, dark.color_ramp.elements[0].color = 0.30, (0.32, 0.22, 0.13, 1)
dark.color_ramp.elements[1].position, dark.color_ramp.elements[1].color = 0.37, (1, 1, 1, 1)
color = n("ShaderNodeMixRGB", {0: 1.0, 1: ramp.outputs[0], 2: dark.outputs[0]}, blend_type="MULTIPLY")
height = n("ShaderNodeMixRGB", {0: 0.35, 1: dark.outputs[0], 2: cells.outputs[0]})
normal = n("ShaderNodeBump", {"Height": height.outputs[0], "Strength": 0.35, "Distance": 0.012})
body = n("ShaderNodeBsdfPrincipled", {"Base Color": color.outputs[0], "Roughness": 0.85, "Specular IOR Level": 0.2, "Normal": normal.outputs[0]})
n("ShaderNodeOutputMaterial", {"Surface": body.outputs[0]})

seal_material, n = material("seal")
seal_image = n("ShaderNodeTexImage", {"Vector": n("ShaderNodeUVMap", uv_map="uv").outputs[0]}, image=bpy.data.images.load(str(PAPER / "seal.png")), extension="CLIP", interpolation="Cubic")
base = n("ShaderNodeMixRGB", {0: seal_image.outputs["Alpha"], 1: (1, 1, 1), 2: seal_image.outputs[0]})
tint = n("ShaderNodeMixRGB", {0: 1.0, 1: base.outputs[0], 2: rgb("#f6efe0")}, blend_type="MULTIPLY")
paper_surface(n, tint.outputs[0], translucent=0.05, bump=0.2)

blocker, n = material("blocker")
n("ShaderNodeOutputMaterial", {"Surface": n("ShaderNodeBsdfDiffuse", {"Color": (0.03, 0.045, 0.04)}).outputs[0]})


# Things ---------------------------------------------------------------------


def lathe(name, profile, mat, segments=192):
    """Turns a profile of radius and height. Points on the axis become one vertex."""
    verts, rings = [], []
    for r, z in profile:
        if r < 1e-6:
            rings.append([len(verts)] * segments)
            verts.append((0, 0, z))
        else:
            rings.append(list(range(len(verts), len(verts) + segments)))
            a = np.arange(segments) * 2 * math.pi / segments
            verts += list(zip(r * np.cos(a), r * np.sin(a), np.full(segments, z)))
    faces = []
    for low, high in zip(rings[:-1], rings[1:]):
        for k in range(segments):
            k2 = (k + 1) % segments
            faces.append(tuple(dict.fromkeys((low[k], low[k2], high[k2], high[k]))))
    return mesh_object(name, verts, faces, mat)


inner, outer = rig.inner_profile(), rig.outer_profile()
lip = np.array([(0.88 + 0.01 * (1 - math.cos(t)), 3.32 + 0.045 * math.sin(t)) for t in np.linspace(0, math.pi / 2, 6)])
# From the foot over the lip and down inside, so that every normal points out of the glass.
jar = lathe("jar", np.vstack([inner[::-1][:-1], lip, outer])[::-1], glass)

table = [(y, 0.0) for y in np.linspace(-26, 5.0, 24)]
table += [(5.0 + 4 * math.sin(t), 4 - 4 * math.cos(t)) for t in np.linspace(0, math.pi / 2, 24)[1:]]
table += [(9.0, z) for z in np.linspace(4, 22, 8)[1:]]
verts = [(x, y, z) for y, z in table for x in (-30, 30)]
mesh_object("table", verts, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(table) - 1)], linen)

LID_BOTTOM, LID_TOP = 3.405, 3.735
edge = 0.035
cork_profile = [(0, 2.96), (0.78, 2.96), (0.795, 2.975), (0.855, 3.36), (0.855, LID_BOTTOM), (0.90, LID_BOTTOM)]
cork_profile += [(0.92 - edge + edge * math.cos(t), LID_TOP - edge + edge * math.sin(t)) for t in np.linspace(-0.2, math.pi / 2, 7)]
cork_profile += [(0.5, LID_TOP + 0.004), (0, LID_TOP + 0.005)]
CORK_REST = np.array([2.34, 0.55, -2.96])
lid = lathe("cork", cork_profile, cork, 128)


# Turned a little to the left, so that it leaves the way out clear for the first note.
SEAL_TURN = math.radians(-21)


def strip():
    """The paper seal runs over the cork, down its side, across the rim and onto the shoulder."""
    shoulder = [(r, z) for r, z in outer[8:] if z > 2.46]
    path = [(0.42, LID_TOP + 0.004), (0.90, LID_TOP + 0.004), (0.925, LID_TOP - 0.03), (0.925, 3.45), (0.99, 3.405), (1.04, 3.36), *shoulder]
    path = np.array(path, float)
    length = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]
    s = np.linspace(0, length[-1], 260)
    line = np.stack([np.interp(s, length, path[:, i]) for i in (0, 1)], 1)
    kernel = np.exp(-np.linspace(-2.2, 2.2, 15) ** 2 / 2)
    kernel /= kernel.sum()
    padded = np.vstack([np.repeat(line[:1], 7, 0), line, np.repeat(line[-1:], 7, 0)])
    line = np.stack([np.convolve(padded[:, i], kernel, "valid") for i in (0, 1)], 1)
    tangent = np.gradient(line, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    line = line + 0.016 * np.stack([-tangent[:, 1], tangent[:, 0]], 1)
    return s, line


s_path, line = strip()
tear = float(np.interp(-3.43, -line[:, 1], s_path))
random = np.random.default_rng(5)
across = np.linspace(-0.28, 0.28, 57)
ragged = tear + 0.012 * np.convolve(random.normal(size=61), np.ones(5) / 5, "valid") * 1.6 + 0.006 * random.normal(size=57)


def strip_piece(name, start, end, n):
    verts, uv = [], []
    for t in np.linspace(0, 1, n):
        for i, w in enumerate(across):
            s = mix(start if np.isscalar(start) else start[i], end if np.isscalar(end) else end[i], t)
            r, z = np.interp(s, s_path, line[:, 0]), np.interp(s, s_path, line[:, 1])
            a = w / max(r, 0.9)
            flat = np.clip((0.92 - r) / 0.05, 0, 1)
            x, y = mix(r * math.sin(a), w, flat), mix(-r * math.cos(a), -r, flat)
            c, d = math.cos(SEAL_TURN), math.sin(SEAL_TURN)
            verts.append((c * x - d * y, d * x + c * y, z))
            uv.append((w / 0.56 + 0.5, (s_path[-1] - s) / 0.80))
    m = len(across)
    faces = [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(n - 1) for i in range(m - 1)]
    return mesh_object(name, verts, faces, seal_material, uv)


seal_top = strip_piece("seal on cork", 0.0, ragged, 60)
seal_bottom = strip_piece("seal on jar", ragged, s_path[-1], 90)
seal_top.parent = lid
for part in (seal_top, seal_bottom):
    keys(part, "hide_render", [0, CUT - 1, CUT], [1, 1, 0])

flat, faces, uv = rig.sheet_grid((9, 7), 7)
slip_meshes = []
for tone in range(len(TINTS)):
    for variant in range(4):
        points = rig.fold(flat, rig.ACROSS, math.radians((172, 166, 175, 169)[variant]), 0.4 + 0.3 * variant) - rig.FOLDED_CENTER
        obj = mesh_object(f"slip {tone} {variant}", points, faces, slip_materials[tone], uv)
        slip_meshes.append(obj.data)
        bpy.data.objects.remove(obj)

film = np.load(CACHE / "slips.npz")["film"].astype(float)
for f in range(1, len(film)):
    flip = (film[f, :, 3:] * film[f - 1, :, 3:]).sum(-1) < 0
    film[f, flip, 3:] *= -1
shown = [B["rainStart"] - 1, *range(B["rainStart"], B["neckOut"] + 41)]
random = np.random.default_rng(12)
tones = random.permutation(np.arange(film.shape[1]) % len(TINTS))
for i in range(film.shape[1]):
    slip = add(f"slip {i}", slip_meshes[tones[i] * 4 + int(random.integers(4))])
    slip.rotation_mode = "QUATERNION"
    keys(slip, "location", shown, film[shown, i, :3])
    keys(slip, "rotation_quaternion", shown, film[shown, i, 3:])
    # They wait above the picture until the rain.
    keys(slip, "hide_render", [0, B["rainStart"] - 1, B["rainStart"]], [1, 1, 0])

flat, faces, uv = rig.sheet_grid((40, 24), 17)
note = mesh_object("first note", np.c_[flat, 0 * flat[:, 0]], faces, note_material, uv)
states = [rig.hero(f) for f in FRAMES]
with open(CACHE / "note.pc2", "wb") as file:
    file.write(struct.pack("<12siiffi", b"POINTCACHE2\0", 1, len(flat), 0.0, 1.0, len(states)))
    for state in states:
        points = rig.fold(flat, state["across"], state["down"], state["curl"]) - state["pivot"]
        file.write(points.astype("<f4").tobytes())
cache = note.modifiers.new("fold", "MESH_CACHE")
cache.cache_format, cache.filepath = "PC2", str(CACHE / "note.pc2")
cache.frame_start = 0
note.rotation_mode = "QUATERNION"
turns = [Matrix(state["rotation"].tolist()).to_quaternion() for state in states]
for a, b in zip(turns[:-1], turns[1:]):
    if a.dot(b) < 0:
        b.negate()
keys(note, "location", FRAMES, [state["center"] for state in states])
keys(note, "rotation_quaternion", FRAMES, turns)


def cork_at(f):
    if f < CUT:
        return CORK_REST, (0, 0, 0.6)
    up, off = B["sealBreaks"], B["corkOff"]
    place = track(f, [(up - 8, 0, 0, 0), (up, 0, 0, 0.012), (up + 8, 0.02, 0, 0.24), (off - 6, 1.25, 0.05, 0.95), (off + 14, 2.5, 0.4, 0.2), (off + 40, *CORK_REST), (B["frames"], *CORK_REST)])
    turn = track(f, [(up - 8, 0, 0), (up, 0.0, 0.03), (up + 8, 0.05, 0.05), (off - 4, 0.40, 0.2), (off + 40, 0, 0.6), (B["frames"], 0, 0.6)])
    return place, (0, turn[0], turn[1])


cork_states = [cork_at(f) for f in FRAMES]
keys(lid, "location", FRAMES, [place for place, _ in cork_states])
keys(lid, "rotation_euler", FRAMES, [turn for _, turn in cork_states])


# Light ----------------------------------------------------------------------

# frame, azimuth and height of the sun in degrees, its strength and colour,
# strength and colour of the room, leaves on the branch, lamp
LIGHT = [
    (0, -72, 27, 1.75, (0.90, 0.95, 1.00), 0.35, (0.88, 0.94, 1.00), 0.0, 0.0),
    (B["sheetArrives"], -54, 36, 1.80, (0.91, 0.95, 1.00), 0.33, (0.91, 0.95, 1.00), 0.0, 0.0),
    (240, -54, 37, 1.86, (0.94, 0.97, 1.00), 0.30, (0.93, 0.96, 1.00), 0.0, 0.0),
    (B["rainStart"], -50, 36, 1.77, (0.90, 0.95, 1.00), 0.28, (0.91, 0.95, 1.00), 0.02, 0.0),
    (B["rainStart"] + 45, -42, 45, 2.38, (1.00, 0.98, 0.93), 0.27, (0.96, 0.98, 0.98), 0.55, 0.0),
    (B["rainStart"] + 85, -28, 54, 2.81, (1.00, 0.97, 0.91), 0.25, (0.98, 0.98, 0.96), 1.0, 0.0),
    (B["rainStart"] + 125, 4, 38, 2.87, (1.00, 0.83, 0.60), 0.22, (1.00, 0.95, 0.89), 0.85, 0.0),
    (B["rainEnd"] - 8, 30, 27, 2.56, (1.00, 0.76, 0.52), 0.22, (0.96, 0.94, 0.94), 0.12, 0.15),
    (CUT - 1, 34, 25, 2.44, (1.00, 0.74, 0.50), 0.22, (0.93, 0.94, 0.97), 0.05, 0.2),
    (CUT, -52, 30, 0.92, (0.80, 0.89, 1.00), 0.18, (0.80, 0.88, 1.00), 0.0, 1.0),
    (B["unfoldDown"], -52, 31, 1.28, (0.90, 0.94, 1.00), 0.21, (0.90, 0.94, 1.00), 0.0, 1.0),
    (B["lightSettles"], -52, 32, 1.65, (0.98, 0.97, 0.98), 0.27, (0.96, 0.96, 1.00), 0.0, 0.8),
    (B["frames"], -52, 32, 1.65, (0.98, 0.97, 0.98), 0.27, (0.96, 0.96, 1.00), 0.0, 0.8),
]


def light_at(f):
    part = [k for k in LIGHT if (k[0] < CUT) == (f < CUT)]
    flat_keys = [(k[0], k[1], k[2], k[3], *k[4], k[5], *k[6], k[7], k[8]) for k in part]
    return track(f, flat_keys)


light = np.array([light_at(f) for f in FRAMES])
sun = add("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.angle = math.radians(1.7)
sun.rotation_mode = "XYZ"
turns = np.radians(np.stack([90 - light[:, 1], 0 * light[:, 0], light[:, 0]], 1))
keys(sun, "rotation_euler", FRAMES, turns)
keys(sun.data, "energy", FRAMES, light[:, 2])
keys(sun.data, "color", FRAMES, light[:, 3:6])

world = scene.world = bpy.data.worlds.new("room")
world.use_nodes = True
background = world.node_tree.nodes["Background"]
keys(background.inputs["Strength"], "default_value", FRAMES, light[:, 6])
keys(background.inputs["Color"], "default_value", FRAMES, np.c_[light[:, 7:10], np.ones(len(light))])

# What the glass sees at its edges: a dark room beside the bright window.
for x, y in ((-9, -3), (9.5, -4)):
    card = mesh_object("dark card", [(x, y - 5, -1), (x, y + 6, -1), (x, y + 6, 12), (x, y - 5, 12)], [(0, 1, 2, 3)], blocker)
    card.visible_camera = card.visible_diffuse = card.visible_shadow = False


def softbox(name, place, target, size, energy, color=(1, 1, 1)):
    lamp = add(name, bpy.data.lights.new(name, "AREA"))
    lamp.data.shape = "RECTANGLE"
    lamp.data.size, lamp.data.size_y = size
    lamp.data.energy, lamp.data.color = energy, color
    lamp.location = place
    lamp.rotation_euler = (Vector(target) - Vector(place)).to_track_quat("-Z", "Y").to_euler()
    lamp.visible_camera = False
    return lamp


softbox("window", (-6.5, -5.5, 4.5), (0, 0, 1.8), (1.6, 5.0), 150, (0.96, 0.98, 1.0))
softbox("fill", (7.0, -3.0, 5.0), (0, 0, 1.6), (0.7, 5.5), 60)
softbox("rim", (2.5, 6.0, 6.5), (0, 0, 2.0), (3.0, 1.5), 110)
softbox("front", (1.5, -9.0, 2.2), (0, 0, 1.4), (5.0, 3.0), 90)
lamp = add("lamp", bpy.data.lights.new("lamp", "POINT"))
lamp.location, lamp.visible_camera = (4.9, 1.4, 3.4), False
lamp.data.shadow_soft_size, lamp.data.color = 0.7, (1.0, 0.60, 0.30)
keys(lamp.data, "energy", FRAMES, 210 * light[:, 11])

# A small warm light goes with the first note through the jar.
glow = add("glow", bpy.data.lights.new("glow", "POINT"))
glow.visible_camera = glow.visible_glossy = glow.visible_transmission = False
glow.data.shadow_soft_size, glow.data.color = 0.35, (1.0, 0.86, 0.66)
keys(glow, "location", FRAMES, [state["center"] + (0.35, -1.35, 0.55 if f >= CUT else 0.05) for f, state in enumerate(states)])


def glow_at(f):
    if f < CUT:
        return smooth(f, B["aboveNeck"], B["land"]) * (1 - 0.8 * smooth(f, B["rainStart"], B["rainStart"] + 60))
    return 0.35 + 0.65 * smooth(f, B["corkOff"] - 14, B["swimStart"] + 6) - 0.74 * smooth(f, B["neckOut"] - 4, B["unfoldAcrossEnd"]) - 0.26 * smooth(f, B["pullBack"], B["pullBack"] + 40)


keys(glow.data, "energy", FRAMES, [(58 if f < CUT else 70) * glow_at(f) for f in FRAMES])

# The year passes outside the window: a branch between the sun and the table.
rigging = add("outside", None)
rigging.rotation_mode = "XYZ"
keys(rigging, "rotation_euler", FRAMES, turns)
random = np.random.default_rng(8)
twigs, leaves = [], []


def grow(start, direction, length, thickness, depth):
    """Adds one crooked twig and what grows from it. The sun shines along -z of this space."""
    point, heading = np.array(start, float), direction
    steps = 7
    for step in range(steps):
        heading += random.normal(0, 0.12)
        following = point + length / steps * np.array([math.cos(heading), math.sin(heading), 0])
        side = np.array([-math.sin(heading), math.cos(heading), 0])
        t0, t1 = (thickness * (1 - 0.8 * (step + k) / steps) for k in (0, 1))
        twigs.append([point - side * t0, point + side * t0, following + side * t1, following - side * t1])
        point = following
        if depth > 0 and step > 0:
            grow(point, heading + random.choice((-1, 1)) * random.uniform(0.45, 0.95), length * random.uniform(0.42, 0.6), thickness * 0.5, depth - 1)
        if depth < 2 and random.uniform() < 0.72:
            leaves.append((point + side * random.normal(0, 0.05), heading + random.uniform(-1.2, 1.2), random.uniform(0.30, 0.50)))


for start, direction, length in (((-7.6, 4.6, 0), -0.32, 7.6), ((-6.4, 0.2, 0), 0.30, 4.6), ((7.8, 6.4, 0), 3.5, 6.2)):
    grow(start, direction, length, 0.075, 2)

quads = np.array(twigs)
branch = mesh_object("branch", quads.reshape(-1, 3) + (0, 0, 15), np.arange(len(quads) * 4).reshape(-1, 4), blocker, shade=False)


def leaf_points(size):
    outline = [(0, 0), (0.28, 0.20), (0.62, 0.22), (1, 0), (0.62, -0.22), (0.28, -0.20)]
    points = []
    for (place, angle, length) in leaves:
        c, s = math.cos(angle), math.sin(angle)
        points += [place + size * length * np.array([c * u - s * v, s * u + c * v, 0]) for u, v in outline]
    return np.array(points) + (0, 0, 15)


crown = mesh_object("leaves", leaf_points(0.0), np.arange(len(leaves) * 6).reshape(-1, 6), blocker, shade=False)
crown.shape_key_add(name="bare")
full = crown.shape_key_add(name="full")
full.data.foreach_set("co", leaf_points(1.0).astype(np.float32).ravel())
keys(full, "value", FRAMES, light[:, 10])

shade = [branch, crown]
autumn = B["rainStart"] + 100
for i in range(26):
    leaf = mesh_object("falling leaf", [(0, 0, 0), (0.13, 0.09, 0), (0.28, 0.1, 0), (0.46, 0, 0), (0.28, -0.1, 0), (0.13, -0.09, 0)], [(0, 1, 2, 3, 4, 5)], blocker, shade=False)
    start = autumn + random.uniform(-10, 48)
    x, sway, spin = random.uniform(-6, 6), random.uniform(0.3, 0.8), random.uniform(-4, 4)
    span = np.arange(int(start), CUT)
    t = (span - span[0]) / 30
    keys(leaf, "location", span, np.stack([x + sway * np.sin(3 * t + i), 6.5 - 5.2 * t, 0 * t + 14], 1))
    keys(leaf, "rotation_euler", span, np.stack([1.1 * np.sin(4 * t + i), 0.9 * np.cos(3 * t), spin * t], 1))
    shade.append(leaf)
for i in range(110):
    flake = mesh_object("snow", [(0.07 * math.cos(a), 0.07 * math.sin(a), 0) for a in np.arange(6) * math.pi / 3], [range(6)], blocker, shade=False)
    span = np.arange(0, B["frames"] + 1, 15)
    x, y, speed = random.uniform(-6, 6), random.uniform(0, 14), random.uniform(0.9, 1.5)
    t = span / 30
    fall = (y - speed * t) % 14 - 7
    place = np.stack([x + 0.35 * np.sin(0.9 * t + i), fall, 0 * t + 13], 1)
    keys(flake, "location", span, place)
    keys(flake, "hide_render", [0, B["rainStart"] - 1, B["rainStart"], CUT], [0, 0, 1, 0])
    shade.append(flake)
for part in shade:
    part.parent = rigging
    part.visible_camera = part.visible_diffuse = part.visible_glossy = part.visible_transmission = False


# Camera ---------------------------------------------------------------------


def above(point, elevation, distance, side=0.0):
    e, a = math.radians(elevation), math.radians(side)
    return np.array(point) + distance * np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])


PAGE = rig.SHEET_AT
READ = rig.hero(B["unfoldAcrossEnd"] + 14)["center"]
b = B
# frame, eye, target, focus distance point, lens, aperture
SHOTS = [
    # An empty jar, a sheet that drifts down to its foot, then the sheet itself
    (0, *above((-1.35, 0, 1.5), 9, 12.2, -9), -1.35, 0, 1.5, 50, 0.050),
    (b["sheetLands"] + 2, *above((-1.15, -0.2, 1.35), 11, 11.3, -6), -1.15, -0.2, 1.35, 50, 0.050),
    (b["sheetArrives"], *above(PAGE + (0, 0.05, 0), 62, 2.18), *(PAGE + (0, 0.06, 0)), 50, 0.045),
    (b["press"], *above(PAGE + (0, 0.02, 0), 66, 2.00), *(PAGE + (0, 0.02, 0)), 50, 0.045),
    (b["foldAcross"], *above(PAGE + (0, 0.02, 0.02), 60, 2.14), *(PAGE + (0, 0.02, 0.02)), 50, 0.045),
    (b["foldDownEnd"] - 8, *above((-0.12, -1.95, 0.5), 38, 3.6, 4), -0.12, -1.95, 0.5, 50, 0.070),
    # Up with the folded slip, through the neck and down behind the glass
    (b["aboveNeck"] - 2, *above((0, -0.4, 3.55), 14, 5.8, 8), 0, -0.4, 3.55, 50, 0.060),
    (b["aboveNeck"] + 14, *above((0.05, -0.3, 2.45), 11, 5.2, 9), 0.05, -0.3, 2.45, 50, 0.060),
    (b["land"] + 4, *above((0.05, -0.7, 0.62), 9, 4.0, 6), 0.05, -0.7, 0.62, 50, 0.060),
    (b["rainStart"] + 6, *above((0.04, -0.7, 0.62), 9, 3.8, 4), 0.04, -0.7, 0.62, 50, 0.060),
    # The year
    (b["rainStart"] + 62, *above((-0.95, -0.2, 1.75), 10, 9.4, -6), -0.95, -0.2, 1.75, 50, 0.055),
    (b["rainStart"] + 120, *above((-1.30, 0, 1.85), 11, 11.2, -17), -1.30, 0, 1.85, 50, 0.055),
    (CUT - 1, *above((-1.36, 0, 1.85), 10, 11.6, -27), -1.36, 0, 1.85, 50, 0.055),
    # December
    (CUT, *above((-0.30, -0.95, 2.86), 17, 3.70, -33), -0.30, -0.95, 2.86, 60, 0.070),
    (b["sealBreaks"], *above((-0.26, -0.95, 2.94), 16, 3.35, -24), -0.26, -0.95, 2.94, 60, 0.070),
    (b["sealBreaks"] + 18, *above((0.10, -0.8, 3.05), 13, 3.9, -5), 0.10, -0.8, 3.05, 56, 0.080),
    (b["swimStart"] - 2, *above((0.06, -0.8, 0.60), 8, 3.7, 3), 0.06, -0.8, 0.60, 50, 0.070),
    (b["swimStart"] + 14, *above((0.05, -0.9, 0.86), 8, 3.7, 3), 0.05, -0.9, 0.86, 50, 0.070),
    (b["neckOut"] - 12, *above((0.0, -0.7, 2.72), 10, 3.7, 2), 0.0, -0.7, 2.72, 50, 0.070),
    (b["neckOut"] + 16, *above((0, -0.6, 4.02), 15, 3.05), 0, -0.6, 4.02, 50, 0.075),
    (b["unfoldAcrossEnd"] + 4, *above(READ, 18, 2.36), *READ, 50, 0.055),
    (b["pullBack"], *above(READ + (0, 0, -0.01), 18, 2.22), *(READ + (0, 0, -0.01)), 50, 0.055),
    (b["pullBack"] + 26, *above((1.0, -0.6, 2.6), 14, 8.2, 3), 1.0, -0.6, 2.6, 50, 0.060),
    (b["pullBack"] + 56, *above((1.62, -0.3, 1.45), 11, 12.4, 5), 1.62, -0.3, 1.45, 50, 0.045),
    (b["frames"], *above((1.62, -0.3, 1.45), 10.6, 12.0, 4), 1.62, -0.3, 1.45, 50, 0.045),
]


def camera_path():
    """Keys give the choreography. A short blur per take takes the corners off the speed."""
    rows = np.array(SHOTS, float)
    result = np.zeros((len(FRAMES), rows.shape[1] - 1))
    window = np.exp(-np.linspace(-2.2, 2.2, 17) ** 2 / 2)
    window /= window.sum()
    for take, frames in ((rows[rows[:, 0] < CUT], range(0, CUT)), (rows[rows[:, 0] >= CUT], range(CUT, B["frames"] + 1))):
        path = np.array([track(f, take) for f in frames])
        padded = np.vstack([np.repeat(path[:1], 8, 0), path, np.repeat(path[-1:], 8, 0)])
        result[frames.start : frames.stop] = np.stack([np.convolve(c, window, "valid") for c in padded.T], 1)
    return result


path = camera_path()
camera = scene.camera = add("camera", bpy.data.cameras.new("camera"))
camera.rotation_mode = "QUATERNION"
aim = [Vector(p[3:6] - p[:3]) for p in path]
turns = [v.to_track_quat("-Z", "Y") for v in aim]
for x, y in zip(turns[:-1], turns[1:]):
    if x.dot(y) < 0:
        y.negate()
keys(camera, "location", FRAMES, path[:, :3])
keys(camera, "rotation_quaternion", FRAMES, turns)
keys(camera.data, "lens", FRAMES, path[:, 6])
camera.data.clip_start, camera.data.clip_end = 0.05, 120
camera.data.dof.use_dof = True


def focus(f):
    """Distance along the view to what matters: the jar's front, or the note while it leads."""
    p, look = path[f], np.array(aim[f].normalized())
    first = B["sheetLands"] + 4
    jar_front = (p[3:6] + (0, -0.6, 0) - p[:3]) @ look
    seal = (np.array([-0.46, -1.2, 2.62]) - p[:3]) @ look
    if f < CUT:
        lead = smooth(f, first - 4, B["sheetArrives"] - 6) * (1 - smooth(f, B["rainStart"], B["rainStart"] + 50))
    else:
        jar_front = mix(seal, jar_front, smooth(f, B["pullBack"], B["pullBack"] + 30))
        lead = smooth(f, B["sealBreaks"] + 8, B["swimStart"] - 4) * (1 - smooth(f, B["pullBack"] + 4, B["pullBack"] + 44))
    return mix(jar_front, (states[f]["center"] - p[:3]) @ look, lead)


keys(camera.data.dof, "focus_distance", FRAMES, [focus(f) for f in FRAMES])
keys(camera.data.dof, "aperture_fstop", FRAMES, 0.05 / (2 * path[:, 7]) * 1.0)

# Picture --------------------------------------------------------------------

r = scene.render
r.engine = "CYCLES"
r.resolution_x, r.resolution_y, r.fps = B["width"], B["height"], B["fps"]
scene.frame_start, scene.frame_end = 0, B["frames"] - 1
r.use_motion_blur, r.motion_blur_shutter, r.motion_blur_position = True, 0.5, "START"
r.use_persistent_data = True
r.image_settings.file_format, r.image_settings.color_depth = "PNG", "16"
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.view_settings.exposure = 0.28
c = scene.cycles
c.device = "GPU"
c.use_adaptive_sampling, c.adaptive_threshold = True, 0.02
c.use_denoising, c.denoiser = True, "OPENIMAGEDENOISE"
c.denoising_input_passes, c.denoising_prefilter, c.denoising_use_gpu = "RGB_ALBEDO_NORMAL", "ACCURATE", True
c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 16, 4, 6
c.transmission_bounces, c.transparent_max_bounces = 14, 24
c.caustics_reflective = c.caustics_refractive = False
c.sample_clamp_indirect = 6
c.blur_glossy = 0.4
c.use_animated_seed = True

bpy.ops.file.make_paths_absolute()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT), relative_remap=False)
print("saved", OUT, "view", scene.view_settings.view_transform)
