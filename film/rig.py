"""Shapes and motion shared by the simulation and the scene. Only needs numpy.

One unit is 100 units of the jar drawing in web/jar.mjs. Up is +z, the camera
looks along +y, and the jar stands on z = 0 around the z axis.
"""

import json
import math
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
BEATS = json.loads((HERE / "beats.json").read_text())

# A slip is 58 x 31 in the drawing. Opened twice it is a sheet of 116 x 62.
SLIP_W, SLIP_H = 0.58, 0.31
SHEET_W, SHEET_H = 2 * SLIP_W, 2 * SLIP_H
SLIP_BOX = (0.58, 0.32, 0.080)
FOLDED_CENTER = np.array([-SLIP_W / 2, -SLIP_H / 2, 0.04])
ACROSS, DOWN = math.radians(178), math.radians(171)


def smooth(t, start=0.0, end=1.0):
    """Ease from 0 to 1 with zero speed and zero acceleration at both ends."""
    x = np.clip((t - start) / (end - start), 0, 1)
    return x * x * x * (x * (x * 6 - 15) + 10)


def mix(a, b, t):
    return a + (b - a) * t


# Jar ----------------------------------------------------------------------


def bezier(p0, p1, p2, p3, n):
    t = np.linspace(0, 1, n)[:, None]
    p0, p1, p2, p3 = map(np.array, (p0, p1, p2, p3))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t**3 * p3


def drawing(points):
    """Turns x, y of the drawing into radius and height."""
    points = np.asarray(points, float)
    return np.stack([points[:, 0] - 180, 414 - points[:, 1]], 1) / 100


def inner_profile():
    """The right half of INTERIOR in web/jar.mjs, from the neck to the middle of the floor."""
    return drawing(
        np.vstack(
            [
                [[268, 82]],
                bezier((268, 100), (268, 126), (303, 130), (303, 172), 28),
                bezier((303, 350), (303, 384), (284, 398), (252, 399), 28),
                [[230, 398.5], [205, 397], [180, 396]],
            ]
        )
    )


def outer_profile():
    """The right half of OUTLINE with the rounded band at the neck, from the lip to the foot."""
    return drawing(
        np.vstack(
            [
                bezier((270, 76), (276, 74), (283, 75), (284, 83), 8),
                bezier((284, 94), (284, 101), (280, 103), (277, 104), 8),
                bezier((276, 106), (277, 123), (314, 129), (314, 172), 28),
                bezier((314, 354), (314, 394), (292, 413), (256, 414), 28),
                [[246, 413.6], [232, 411], [205, 408], [180, 407]],
            ]
        )
    )


_INNER = inner_profile()


def inner_radius(z):
    wall = _INNER[:-3]
    return np.interp(z, wall[::-1, 1], wall[::-1, 0], left=0.0, right=0.88)


def floor_height(r):
    floor = _INNER[29:]
    return np.interp(r, floor[::-1, 0], floor[::-1, 1])


# Paper --------------------------------------------------------------------


def _bend(s, angle, radius):
    """An arc-length true bend around s = 0. Returns the line and its normal."""
    half = radius * math.pi / 2
    s = np.asarray(s, float)
    if abs(angle) < 1e-5:
        return np.stack([s, 0 * s], -1), np.stack([0 * s, 0 * s + 1], -1)
    big = 2 * half / angle
    theta = angle * np.clip((s + half) / (2 * half), 0, 1)
    line = np.stack([-half + big * np.sin(theta), big * (1 - np.cos(theta))], -1)
    line[..., 0] += np.minimum(s + half, 0)
    after = np.maximum(s - half, 0)
    line[..., 0] += np.cos(theta) * after
    line[..., 1] += np.sin(theta) * after
    return line, np.stack([-np.sin(theta), np.cos(theta)], -1)


def crease_coords(size, crease, fine, coarse):
    middle = np.linspace(-crease, crease, fine)
    side = np.linspace(crease, size / 2, coarse)[1:]
    return np.concatenate([-side[::-1], middle, side])


def sheet_grid(coarse=(26, 16), fine=9):
    """Flat sheet. Returns points, faces and uv."""
    xs = crease_coords(SHEET_W, 0.02, fine, coarse[0])
    ys = crease_coords(SHEET_H, 0.055, fine, coarse[1])
    x, y = np.meshgrid(xs, ys)
    n, m = len(xs), len(ys)
    index = np.arange(n * m).reshape(m, n)
    faces = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], -1).reshape(-1, 4)
    uv = np.stack([x.ravel() / SHEET_W + 0.5, y.ravel() / SHEET_H + 0.5], 1)
    return np.stack([x.ravel(), y.ravel()], 1), faces, uv


def fold(flat, across, down, curl=0.0):
    """Folds the right half over the left one, then the top over the bottom. Writing is on +z."""
    line, normal = _bend(flat[:, 0], across, 0.010)
    x, z = line[:, 0], line[:, 1]
    # A sheet lifted by its corner is never perfectly flat.
    curl = curl * math.cos(across / 2) ** 2
    z = z + curl * normal[:, 1] * ((flat[:, 0] / SLIP_W) ** 2 * 0.05 + (flat[:, 1] / SLIP_H) ** 2 * 0.018)
    line, normal = _bend(flat[:, 1], down, 0.030)
    return np.stack([x, line[:, 0] + normal[:, 0] * z, line[:, 1] + normal[:, 1] * z], 1)


# Rotations ----------------------------------------------------------------


def rot(axis, degrees):
    a = math.radians(degrees)
    c, s = math.cos(a), math.sin(a)
    return {
        "x": np.array([[1, 0, 0], [0, c, -s], [0, s, c]]),
        "y": np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]),
        "z": np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]),
    }[axis]


def pose_matrix(pitch, roll=0.0, yaw=0.0):
    """Pitch 0 lies on the table with the writing up. Pitch 90 stands and faces the camera."""
    return rot("z", yaw) @ rot("x", pitch) @ rot("y", roll)


def track(frame, keys):
    """Cubic Hermite through (frame, value...) keys. Overshoot free, like PCHIP."""
    keys = np.array(keys, float)
    t, v = keys[:, 0], keys[:, 1:]
    h = np.diff(t)[:, None]
    slope = np.diff(v, axis=0) / h
    d = np.zeros_like(v)
    a, b = slope[:-1], slope[1:]
    w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        d[1:-1] = np.where(a * b > 0, (w1 + w2) / (w1 / a + w2 / b), 0)
    f = float(np.clip(frame, t[0], t[-1]))
    i = int(np.clip(np.searchsorted(t, f, side="right") - 1, 0, len(h) - 1))
    s = (f - t[i]) / h[i, 0]
    return (
        v[i] * (1 + 2 * s) * (1 - s) ** 2
        + d[i] * h[i] * s * (1 - s) ** 2
        + v[i + 1] * s * s * (3 - 2 * s)
        + d[i + 1] * h[i] * s * s * (s - 1)
    )


# The first note -----------------------------------------------------------

REST_PITCH, REST_ROLL = 141.0, 4.0


def _rest_position():
    """The deepest place in the front corner of the floor that the folded slip fits into."""
    rotation = pose_matrix(REST_PITCH, REST_ROLL)
    half = np.array(SLIP_BOX) / 2
    u = np.linspace(-1, 1, 9)
    box = np.array([(a, b, c) for a in u for b in u for c in (-1, 1)]) * half
    points = box @ rotation.T
    best = None
    for y in np.linspace(-1.05, -0.6, 91):
        for z in np.linspace(0.6, 0.15, 91):
            p = points + (0.06, y, z)
            r = np.hypot(p[:, 0], p[:, 1])
            if np.all(r < inner_radius(p[:, 2]) - 0.012) and np.all(p[:, 2] > floor_height(r) + 0.012):
                if best is None or z - 0.35 * -y < best[0]:
                    best = (z - 0.35 * -y, y, z)
    return np.array([0.06, best[1], best[2]])


REST = _rest_position()
SHEET_AT = np.array([0.0, -2.1, 0.004])


def hero(frame):
    """Fold angles, centre, rotation and curl of the first note at a film frame."""
    b = BEATS
    f = frame
    if f < b["cut"]:
        across = ACROSS * smooth(f, b["foldAcross"], b["foldAcrossEnd"])
        down = DOWN * smooth(f, b["foldDown"], b["foldDownEnd"])
        above, land = b["aboveNeck"], b["land"]
        folded = FOLDED_CENTER + SHEET_AT
        keys = [
            (b["lift"], *folded),
            (b["lift"] + 12, folded[0], -2.3, 0.42),
            (b["lift"] + 26, -0.16, -1.95, 2.75),
            (above, 0.0, -0.34, 4.06),
            (above + 5, 0.02, -0.12, 3.86),
            (above + 13, 0.10, -0.10, 2.85),
            (above + 22, 0.17, -0.30, 1.72),
            (above + 30, 0.10, -0.62, 0.82),
            (land, *REST),
        ]
        center = track(f, keys)
        pitch = track(f, [(b["lift"] + 4, 0), (above - 6, 38), (above + 8, 72), (above + 22, 104), (above + 30, 156), (land, REST_PITCH)])[0]
        roll = track(f, [(b["lift"] + 4, 0), (above - 12, -16), (above + 6, 10), (above + 18, -15), (above + 28, 9), (land, REST_ROLL)])[0]
        yaw = track(f, [(b["lift"] + 4, 0), (above - 8, 13), (above + 12, -9), (above + 24, 6), (land, 0)])[0]
        curl = 0.35 + 0.65 * smooth(f, b["foldAcross"] - 10, b["foldAcross"] + 10)
        flatness = 1 - smooth(f, b["foldAcross"], b["foldDownEnd"])
        if f < b["sheetLands"]:
            # It sails down like any sheet of paper, swinging less and less.
            fall = f / b["sheetLands"]
            left = (1 - fall) ** 1.3
            swing = math.sin(f / 30 * 4.4 + 0.6)
            center = SHEET_AT + left * np.array([0.45 + 0.55 * swing, 0.25 - 0.2 * swing, 0]) + (0, 0, 3.0 * (1 - smooth(fall) * 0.45 - fall * 0.55))
            facing = 1 - smooth(fall, 0.45, 1.0)
            pitch, roll, yaw = facing * (58 + 9 * math.cos(f / 30 * 4.4)), left * -20 * math.cos(f / 30 * 4.4 + 0.6), left * 10
            curl = 0.35 + 0.65 * left
    else:
        across = ACROSS * (1 - 0.978 * smooth(f, b["unfoldAcross"], b["unfoldAcrossEnd"]))
        down = DOWN * (1 - 0.975 * smooth(f, b["unfoldDown"], b["unfoldDownEnd"]))
        start, out = b["swimStart"], b["neckOut"]
        span = out - start
        back = b["pullBack"]
        keys = [
            (start, *REST),
            (start + span * 0.22, 0.10, -0.99, 0.52),
            (start + span * 0.62, 0.20, -1.01, 1.95),
            (start + span * 0.80, 0.16, -0.72, 2.66),
            (out, 0.06, -0.40, 3.72),
            (out + 20, 0.0, -0.66, 4.12),
            (out + 46, 0.0, -0.80, 4.16),
            (back, 0.0, -0.80, 4.13),
            (back + 20, -0.02, -1.75, 3.25),
            (back + 38, 0.0, -2.15, 1.15),
            (back + 54, *SHEET_AT),
            (b["frames"], *SHEET_AT),
        ]
        center = track(f, keys)
        pitch = track(f, [(start, REST_PITCH), (start + span * 0.3, 97), (start + span * 0.66, 88), (start + span * 0.82, 66), (out, 80), (out + 24, 74), (out + 48, 72), (back, 72), (back + 24, 56), (back + 54, 0), (b["frames"], 0)])[0]
        roll = track(f, [(start, REST_ROLL), (start + span * 0.4, -5), (out, 5), (out + 30, -1.5), (out + 60, 0.4), (back, 0), (back + 26, -7), (back + 54, 0), (b["frames"], 0)])[0]
        yaw = track(f, [(start, 0), (out, -6), (out + 40, 2), (back, 0), (back + 28, 7), (back + 54, 0), (b["frames"], 0)])[0]
        curl = 1.0
        flatness = smooth(f, b["unfoldDown"], b["unfoldAcrossEnd"])
    rotation = pose_matrix(pitch, roll, yaw)
    pivot = mix(FOLDED_CENTER, np.zeros(3), flatness)
    if f < b["cut"]:
        # On the table the lower left quarter stays where it lies.
        if b["sheetLands"] <= f < b["lift"]:
            center = SHEET_AT + pivot
        if f >= b["lift"]:
            center = center + (pivot - FOLDED_CENTER) * (1 - smooth(f, b["lift"], b["lift"] + 14))
    return {"across": across, "down": down, "center": center, "rotation": rotation, "pivot": pivot, "curl": curl}
