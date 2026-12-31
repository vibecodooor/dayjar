# Dayjar film, 2027

[Watch the 30-second trailer](../docs/media/dayjar-2027.mp4), 1920 × 1080 at 30 fps. One note is written on January 1, folded into the jar and found again when the year is opened. The jar follows the drawing in `web/jar.mjs`, and the page on the table uses `web/styles.css`.

| File | Makes |
|---|---|
| `beats.json` | Every cue as a frame number. All other files read it. |
| `rig.py` | The jar's profile, how paper folds, and the path of the first note |
| `simulate.py` | 364 slips falling into the jar, and the swim back up in December |
| `paper.mjs` | What is written on the page, one image per frame, and the 2027 seal |
| `titles.mjs` | The type over the picture |
| `scene.py` | Materials, light, camera and the Blender file |
| `render.py` | Frames. Existing ones are skipped, so a run can stop and continue. |
| `score.py` | Music and paper sounds, all synthesised |
| `encode.sh` | The silent master and the version with sound |
| `sheet.sh` | Contact sheets for review |

## Build

This needs Blender 5.3 on a Mac with Metal, Node, ffmpeg, uv and Chromium with `playwright-core`. Use the same browser setup as the [app checks](../README.md#development). You can also set `DAYJAR_PLAYWRIGHT` to an absolute path to the `playwright-core` module.

```sh
W="$HOME/dayjar-film27"
mkdir -p "$W"
blender -b --factory-startup --python film/simulate.py -- "$W"/cache
node film/paper.mjs "$W"/paper
node film/titles.mjs "$W"/cache "$W"/titles
blender -b --factory-startup --python film/scene.py -- "$W"/cache "$W"/paper "$W"/film.blend
blender -b "$W"/film.blend --python film/render.py -- "$W"/frames 112 100 0-899
uv run --with numpy python film/score.py "$W"/cache "$W"/score-raw.wav
film/encode.sh "$W"
```

For a quick look, render every tenth frame at 30 percent with `16 30 0-899:10`. To share the work, copy the Blender file with `paper/` and `cache/` to another Mac and give each one a range of frames.
