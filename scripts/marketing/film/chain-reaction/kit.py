"""Shapes and motion for Blender: every edge is beveled, and every move is keyed twice a frame for motion blur."""

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import looks
import run as physics

FRAMES = np.arange(0, int(physics.LENGTH * physics.FPS) + 1, 0.5)
TIMES = FRAMES / physics.FPS


def finish(name, mesh, look, parent=None, at=(0, 0, 0), turn=(0, 0, 0), sharp=35):
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=np.radians(sharp))
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(thing)
    thing.location, thing.rotation_euler, thing.parent = at, turn, parent
    mesh.materials.append(looks.get(look))
    return thing


def from_bmesh(name, bm, look, **place):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return finish(name, mesh, look, **place)


def empty(name, at=(0, 0, 0), turn=(0, 0, 0), parent=None):
    thing = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(thing)
    thing.location, thing.rotation_euler, thing.parent = at, turn, parent
    return thing


def box(name, size, look, bevel=0.08, shift=(0, 0, 0), **place):
    """A block. `shift` moves it off its own origin, so it can turn around an edge."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(shift) @ Matrix.Diagonal((*size, 1)), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.45), segments=3, profile=0.5, affect="EDGES")
    return from_bmesh(name, bm, look, **place)


def rounded(profile, radius):
    """Rounds a profile's corners, so nothing turned on the lathe has a razor edge."""
    p = [np.array(q, float) for q in profile]
    out = [p[0]]
    for a, b, c in zip(p, p[1:], p[2:]):
        one, two = a - b, c - b
        size = min(radius, np.linalg.norm(one) * 0.45, np.linalg.norm(two) * 0.45)
        one, two = one / np.linalg.norm(one) * size, two / np.linalg.norm(two) * size
        for u in np.linspace(0, 1, 5):
            out.append((1 - u) ** 2 * (b + one) + 2 * u * (1 - u) * b + u * u * (b + two))
    out.append(p[-1])
    return out


def lathe(name, profile, look, sides=96, soft=0.06, closed=False, axis="z", **place):
    """Turns a (radius, height) profile around an axis."""
    p = np.array(rounded(profile, soft) if soft else profile, float)
    angles = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    rows = np.stack([np.outer(p[:, 0], np.cos(angles)), np.outer(p[:, 0], np.sin(angles)), np.repeat(p[:, 1:2], sides, 1)], -1)
    if axis == "x":
        rows = rows[..., [2, 0, 1]]
    if axis == "y":
        rows = rows[..., [1, 2, 0]]
    count = len(p)
    faces = []
    for i in range(count if closed else count - 1):
        j = (i + 1) % count
        for k in range(sides):
            n = (k + 1) % sides
            faces.append((i * sides + k, i * sides + n, j * sides + n, j * sides + k))
    if not closed:
        faces += [tuple(range(sides)), tuple((count - 1) * sides + k for k in range(sides))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(rows.reshape(-1, 3).tolist(), [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bpy.data.meshes.remove(mesh)
    return from_bmesh(name, bm, look, **place)


def rod(name, a, b, radius, look, soft=0.05, sides=32, **place):
    """A turned bar from one point to another."""
    a, b = Vector(a), Vector(b)
    length = (b - a).length
    thing = lathe(name, [(0, 0), (radius, 0), (radius, length), (0, length)], look, sides, soft, **place)
    thing.matrix_local = Matrix.Translation(a) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    return thing


def sweep(name, path, radius, look, sides=20, inner=0, **place):
    """A bar bent along a path, or a tube with `inner`."""
    path = np.array(path, float)
    way = np.gradient(path, axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    side = np.cross(way, (0, 0, 1.0))
    flat = np.linalg.norm(side, axis=1) < 1e-3
    side[flat] = (0, 1.0, 0)
    side /= np.linalg.norm(side, axis=1)[:, None]
    # Keeps the tube from flipping where it runs straight down.
    for i in range(1, len(side)):
        if side[i] @ side[i - 1] < 0:
            side[i] = -side[i]
    up = np.cross(side, way)
    angles = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = np.cos(angles)[None, :, None] * side[:, None] + np.sin(angles)[None, :, None] * up[:, None]
    n = len(path)
    verts = (path[:, None] + ring * radius).reshape(-1, 3)
    faces = [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(n - 1) for k in range(sides)]
    if inner:
        verts = np.vstack([verts, (path[:, None] + ring * inner).reshape(-1, 3)])
        o = n * sides
        faces += [(o + i * sides + k, o + (i + 1) * sides + k, o + (i + 1) * sides + (k + 1) % sides, o + i * sides + (k + 1) % sides) for i in range(n - 1) for k in range(sides)]
        for i in (0, (n - 1) * sides):
            faces += [(i + k, i + (k + 1) % sides, o + i + (k + 1) % sides, o + i + k) for k in range(sides)]
    else:
        faces += [tuple(range(sides)), tuple((n - 1) * sides + k for k in range(sides))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts.tolist(), [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    return from_bmesh(name, bm, look, **place)


def plate(name, outline, depth, look, bevel=0.06, holes=(), axis="y", **place):
    """A flat shape cut from sheet: an outline in its own plane, given some thickness and soft edges."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions, curve.fill_mode = "2D", "BOTH"
    curve.extrude, curve.bevel_depth, curve.bevel_resolution = max(depth / 2 - bevel, 0.001), bevel, 2
    curve.offset = -bevel
    for loop in (outline, *holes):
        line = curve.splines.new("POLY")
        line.points.add(len(loop) - 1)
        line.points.foreach_set("co", np.column_stack([np.array(loop, float), np.zeros(len(loop)), np.ones(len(loop))]).ravel())
        line.use_cyclic_u = True
    thing = bpy.data.objects.new(name, curve)
    mesh = bpy.data.meshes.new_from_object(thing)
    bpy.data.objects.remove(thing)
    # Drawn flat, then stood up to face the camera.
    if axis == "y":
        mesh.transform(Matrix.Rotation(np.pi / 2, 4, "X"))
    if axis == "x":
        mesh.transform(Matrix.Rotation(np.pi / 2, 4, "Z") @ Matrix.Rotation(np.pi / 2, 4, "X"))
    mesh.materials.clear()
    return finish(name, mesh, look, **place)


def circle(radius, at=(0, 0), sides=64, start=0.0, end=2 * np.pi):
    a = np.linspace(start, end, sides, endpoint=abs(end - start) < 2 * np.pi - 1e-6)
    return [(at[0] + radius * np.cos(q), at[1] + radius * np.sin(q)) for q in a]


def slab(width, height, radius, at=(0, 0)):
    """A rounded rectangle."""
    w, h = width / 2 - radius, height / 2 - radius
    out = []
    for x, y, a in ((w, h, 0), (-w, h, 90), (-w, -h, 180), (w, -h, 270)):
        out += circle(radius, (at[0] + x, at[1] + y), 10, np.radians(a), np.radians(a + 90))
    return out


def words(name, text, size, look, depth=0.02, font=None, bold=0.0, **place):
    """Letters printed or engraved on a part, facing the camera. `bold` thickens them, in centimeters."""
    curve = bpy.data.curves.new(name, "FONT")
    curve.body, curve.size, curve.extrude, curve.offset = text, size, depth, bold
    curve.align_x, curve.align_y = "CENTER", "CENTER"
    if font:
        curve.font = font
    thing = bpy.data.objects.new(name, curve)
    mesh = bpy.data.meshes.new_from_object(thing)
    bpy.data.objects.remove(thing)
    mesh.transform(Matrix.Rotation(np.pi / 2, 4, "X"))
    mesh.materials.clear()
    return finish(name, mesh, look, **place)


def key(thing, path, values, index=-1):
    """Keys a move at every half frame. A part that never moves gets no keys."""
    values = np.asarray(values, float)
    if values.ndim == 2:
        for i in range(values.shape[1]):
            key(thing, path, values[:, i], i)
        return
    moving = np.flatnonzero(np.abs(np.diff(values)) > 1e-7)
    if not len(moving):
        spot = thing.path_resolve(path)
        if index >= 0:
            spot[index] = values[0]
        else:
            *owner, name = path.split(".")
            setattr(thing.path_resolve(owner[0]) if owner else thing, name, values[0])
        return
    # Holds before and after the move need one key each.
    a, b = moving[0], moving[-1] + 2
    if not thing.animation_data:
        thing.animation_data_create()
    if not thing.animation_data.action:
        thing.animation_data.action = bpy.data.actions.new(f"{thing.name} moves")
    line = thing.animation_data.action.fcurve_ensure_for_datablock(thing, path, index=max(index, 0))
    line.keyframe_points.add(b - a)
    line.keyframe_points.foreach_set("co", np.column_stack([FRAMES[a:b], values[a:b]]).ravel())
    line.keyframe_points.foreach_set("interpolation", np.ones(b - a, int))
    line.update()


def follow(thing, path):
    key(thing, "location", path)


def rolling(thing, path):
    """Turns a ball as it rolls, from the ground it covers."""
    grip = physics.SEAT / (physics.BALL + physics.RAIL)
    turn = Matrix.Identity(3).to_quaternion()
    out = [tuple(turn)]
    for a, b in zip(path, path[1:]):
        step = Vector(b - a)
        ground = Vector((step.x, step.y, 0))
        if ground.length > 1e-6:
            axis = Vector((0, 0, 1)).cross(ground)
            turn = Matrix.Rotation(ground.length / grip, 3, axis.normalized()).to_quaternion() @ turn
        out.append(tuple(turn))
    out = np.array(out)
    # Neighboring turns stay on the same side, so nothing spins the long way round between two keys.
    for i in range(1, len(out)):
        if out[i] @ out[i - 1] < 0:
            out[i] = -out[i]
    thing.rotation_mode = "QUATERNION"
    key(thing, "rotation_quaternion", out)
