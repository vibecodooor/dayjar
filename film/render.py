"""Renders frames that do not exist yet, so a run can stop and continue.

blender -b film.blend --python film/render.py -- <out dir> <samples> <percent> <frames>
<frames> is a list like 0-899 or 0-899:30 or 12,40,300-320.
"""

import sys
import time
from pathlib import Path

import bpy

out, samples, percent, wanted = sys.argv[sys.argv.index("--") + 1 :][:4]
out = Path(out).resolve()
out.mkdir(parents=True, exist_ok=True)

frames = []
for part in wanted.split(","):
    span, _, step = part.partition(":")
    first, _, last = span.partition("-")
    frames += range(int(first), int(last or first) + 1, int(step or 1))

preferences = bpy.context.preferences.addons["cycles"].preferences
preferences.compute_device_type = "METAL"
preferences.get_devices()
for device in preferences.devices:
    device.use = device.type == "METAL"

scene = bpy.context.scene
# The film can be rendered on another Mac, next to a copy of its paper and cache folders.
base = Path(bpy.data.filepath).parent
for image in bpy.data.images:
    if image.filepath:
        image.filepath = str(base / "paper" / Path(image.filepath).name)
bpy.data.objects["first note"].modifiers["fold"].filepath = str(base / "cache" / "note.pc2")
scene.cycles.samples = int(samples)
scene.render.resolution_percentage = int(percent)
scene.render.image_settings.compression = 5
for frame in frames:
    target = out / f"frame_{frame:04d}.png"
    if target.exists():
        continue
    began = time.time()
    scene.frame_set(frame)
    part = target.with_name(f"part_{frame:04d}.png")
    scene.render.filepath = str(part)
    bpy.ops.render.render(write_still=True)
    part.rename(target)
    print(f"frame {frame} {time.time() - began:.1f}s", flush=True)
