"""Drops 364 folded slips into the jar and lets the first note swim out in December.

blender -b --factory-startup --python film/simulate.py -- <cache dir> [seed]
Writes slips.npz with one position and quaternion per slip and film frame.
"""

import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rig

ARGS = sys.argv[sys.argv.index("--") + 1 :]
OUT = Path(ARGS[0])
SEED = int(ARGS[1]) if len(ARGS) > 1 else 31
B = rig.BEATS
COUNT = 364
SETTLE = 130  # simulated frames that are not shown, between the last slip and December
RAIN = B["rainEnd"] - B["rainStart"]
SWIM = B["neckOut"] + 40 - B["swimStart"]
LEAD = 6
DRIFT = 4.0  # units per second
LAST = 1 + RAIN + SETTLE + SWIM

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.gravity = (0, 0, -13)
scene.frame_start, scene.frame_end = 1 - LEAD, LAST
bpy.ops.rigidbody.world_add()
world = scene.rigidbody_world
world.substeps_per_frame = 24
world.solver_iterations = 40
world.use_split_impulse = True
world.point_cache.frame_start, world.point_cache.frame_end = 1 - LEAD, LAST


def body(obj, kind, shape, **settings):
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.rigidbody.object_add(type=kind)
    obj.rigid_body.collision_shape = shape
    for key, value in settings.items():
        setattr(obj.rigid_body, key, value)
    return obj


# Convex blocks around the inside of the glass. Thin slips tunnel through a mesh shell.
inner = rig.inner_profile()
wall = np.vstack([[[0.88, 13.0]], inner[[0, 6, 12, 17, 22, 28, 34, 40, 45, 50, 56]], inner[-2:-1], [[0.0, inner[-1, 1]]]])
SEGMENTS = 40
CUBE = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
for (r0, z0), (r1, z1) in zip(wall[:-1], wall[1:]):
    out = np.array([z0 - z1, -(r0 - r1)]) / math.hypot(r0 - r1, z0 - z1) * 0.5
    for k in range(SEGMENTS):
        corners = []
        for a in (2 * math.pi * k / SEGMENTS, 2 * math.pi * (k + 1) / SEGMENTS):
            grow = 1 / math.cos(math.pi / SEGMENTS)
            for r, z in ((r0, z0), (r1, z1)):
                for dr, dz in ((0, 0), out):
                    corners.append(((r + dr) * grow * math.cos(a), (r + dr) * grow * math.sin(a), z + dz))
        block = bpy.data.meshes.new("block")
        middle = np.mean(corners, axis=0)
        block.from_pydata([tuple(c) for c in np.array(corners) - middle], [], CUBE)
        block_object = bpy.data.objects.new("block", block)
        block_object.location = middle
        body(block_object, "PASSIVE", "CONVEX_HULL", friction=0.35, restitution=0.02, use_margin=True, collision_margin=0.002)

w, h, d = rig.SLIP_BOX
box = bpy.data.meshes.new("slip")
corners = [(x * w / 2, y * h / 2, z * d / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
box.from_pydata(corners, [], CUBE)

random = np.random.default_rng(SEED)
paper = dict(mass=0.02, friction=0.45, restitution=0.02, linear_damping=0.22, angular_damping=0.35, use_margin=True, collision_margin=0.004)

# The rain starts gently, one slip at a time, and thins out again before the cut.
share = (np.arange(COUNT) + 0.5) / COUNT
when = np.interp(share, [0, 0.03, 0.12, 0.9, 1], [0, 0.10, 0.22, 0.90, 1.0])
release = np.round(2 + when * (RAIN - 34)).astype(int)


def starts():
    """A free spot in the air above the neck for every slip, clear of those already falling."""
    spots = []
    for i, f in enumerate(release):
        best, most = None, -1
        for _ in range(60):
            angle, radius = random.uniform(0, 2 * math.pi), 0.56 * math.sqrt(random.uniform())
            spot = np.array([radius * math.cos(angle), radius * math.sin(angle), random.uniform(5.2, 9.0)])
            near = 9.0
            for g, other in spots[-30:]:
                t = (f - g) / 30
                fallen = other - (0, 0, DRIFT * t + 6.5 * t * t)
                near = min(near, np.linalg.norm(fallen - spot))
            if near > most:
                best, most = spot, near
        spots.append((f, best))
    return [spot for _, spot in spots]


START = starts()
slips = []
for i in range(COUNT):
    slip = body(bpy.data.objects.new(f"slip{i}", box), "ACTIVE", "BOX", **paper)
    slip.rigid_body.use_deactivation = True
    slip.rigid_body.deactivate_linear_velocity = 0.08
    slip.rigid_body.deactivate_angular_velocity = 0.15
    slip.rotation_mode = "QUATERNION"
    start = START[i]
    turn = rig.pose_matrix(random.uniform(-70, 70), random.uniform(-40, 40), random.uniform(0, 360))
    slip.rotation_quaternion = Matrix(turn.tolist()).to_quaternion()
    f = int(release[i])
    # Every slip drifts down at one speed until its release, so none of them starts with a jolt.
    for frame in (1 - LEAD, f + 1):
        slip.location = start + (0, 0, DRIFT * (f - frame) / 30)
        slip.keyframe_insert("location", frame=frame)
    slip.rigid_body.kinematic = True
    slip.rigid_body.keyframe_insert("kinematic", frame=1 - LEAD)
    slip.rigid_body.keyframe_insert("kinematic", frame=f)
    slip.rigid_body.kinematic = False
    slip.rigid_body.keyframe_insert("kinematic", frame=f + 1)
    for layer in slip.animation_data.action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for key in curve.keyframe_points:
                        key.interpolation = "LINEAR" if "location" in curve.data_path else "CONSTANT"
    slips.append(slip)

hero = body(bpy.data.objects.new("hero", box), "ACTIVE", "BOX", **{**paper, "friction": 0.05})
hero.rigid_body.kinematic = True
hero.rotation_mode = "QUATERNION"
swim_from = 1 + RAIN + SETTLE
for sim in [1, *range(swim_from, LAST + 1)]:
    film = B["swimStart"] + max(0, sim - swim_from)
    state = rig.hero(film)
    hero.location = state["center"]
    hero.rotation_quaternion = Matrix(state["rotation"].tolist()).to_quaternion()
    hero.keyframe_insert("location", frame=sim)
    hero.keyframe_insert("rotation_quaternion", frame=sim)

place = np.zeros((LAST + 1, COUNT, 7), np.float32)
for f in range(1 - LEAD, LAST + 1):
    scene.frame_set(f)
    if f < 1:
        continue
    for i, slip in enumerate(slips):
        m = slip.matrix_world
        place[f, i, :3] = m.translation
        place[f, i, 3:] = m.to_quaternion()
    if f % 40 == 0:
        print("sim", f, "of", LAST, flush=True)

# Map simulated frames to film frames. Shown: the rain, a still jar at the cut, the swim.
film = np.zeros((B["frames"] + 1, COUNT, 7), np.float32)
for f in range(B["frames"] + 1):
    if f < B["cut"]:
        s = f - B["rainStart"] + 1
    else:
        s = swim_from + (f - B["swimStart"])
        s = max(s, swim_from)
    film[f] = place[int(np.clip(s, 1, LAST))]
r = np.hypot(film[..., 0], film[..., 1])
end = film[B["cut"]]
print("top of the heap", np.percentile(end[:, 2], [50, 90, 99, 100]), "outside", int((np.hypot(end[:, 0], end[:, 1]) > 1.25).sum()), "below", int((end[:, 2] < 0).sum()))
moved = np.linalg.norm(place[swim_from, :, :3] - place[swim_from - 10, :, :3], axis=1).max()
print("still moving before December", moved)
wake = film[B["neckOut"] - 6 : B["neckOut"] + 40, :, 2]
print("highest slip behind the first note", round(float(wake.max()), 2), "after", round(float(wake[-1].max()), 2))
OUT.mkdir(parents=True, exist_ok=True)
np.savez_compressed(OUT / "slips.npz", film=film)

# A slip counts once it has passed the neck.
first = {i: next(f for f in range(B["rainStart"] + int(release[i]), B["cut"] + 1) if film[f, i, 2] < 3.0) for i in range(COUNT)}
(OUT / "landed.json").write_text(json.dumps(sorted(first.values())))
