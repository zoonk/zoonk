"""Extruded letters that land one by one, and the logo."""

import json
import math

import bpy

from .stage import empty, linear, link, material, spring

_outlines = {}


def load(path):
    with open(path) as file:
        _outlines.update(json.load(file))


def outline(name, contours, size, depth, mat, parent, round=0.008, at=(0, 0, 0)):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions, curve.fill_mode = "2D", "BOTH"
    curve.extrude, curve.bevel_depth, curve.bevel_resolution = depth / 2, round * size, 2
    curve.offset = -round * size
    for contour in contours:
        line = curve.splines.new("POLY")
        line.points.add(len(contour) - 1)
        for point, (x, y) in zip(line.points, contour):
            point.co = (x * size, y * size, 0, 1)
        line.use_cyclic_u = True
    curve.materials.append(mat)
    obj = link(bpy.data.objects.new(name, curve), parent)
    obj.rotation_euler = (math.pi / 2, 0, 0)
    obj.location = at
    return obj


def paint(color, glow=0.62):
    """Letters stay their own flat color in any light, with shaded sides."""
    name = f"type:{color}:{glow}"
    known = name in bpy.data.materials
    dark = sum(linear(color)[:3]) < 0.6
    mat = material(name, color, rough=0.95 if dark else 0.4, coat=0 if dark else 0.15, glow=0.9 if dark else glow, shine=0.0 if dark else 0.5)
    if known or dark:
        return mat
    # The sides fall into a cooler shade, so white letters read as solid blocks.
    tree = mat.node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    coord, split = tree.nodes.new("ShaderNodeTexCoord"), tree.nodes.new("ShaderNodeSeparateXYZ")
    facing, shade = tree.nodes.new("ShaderNodeMath"), tree.nodes.new("ShaderNodeMix")
    facing.operation, shade.data_type = "ABSOLUTE", "RGBA"
    face = linear(color)
    shade.inputs[6].default_value = (face[0] * 0.42, face[1] * 0.5, face[2] * 0.78, 1)
    shade.inputs[7].default_value = face
    tree.links.new(coord.outputs["Normal"], split.inputs[0])
    tree.links.new(split.outputs["Z"], facing.inputs[0])
    tree.links.new(facing.outputs[0], shade.inputs[0])
    tree.links.new(shade.outputs[2], shader.inputs["Base Color"])
    tree.links.new(shade.outputs[2], shader.inputs["Emission Color"])
    return mat


class Words:
    """Lines of standing letters. Each letter has its own pivot at its foot, so it can hop and tip."""

    def __init__(self, lines, size=1.5, colors=("#ffffff",), align="center", style="head", depth=0.3, gap=0.98, parent=None):
        self.root = empty("words", parent=parent)
        self.letters, self.size = [], size
        self.width = 0
        for row, text in enumerate(lines):
            shape = _outlines[style][text]
            width = shape["width"] * size
            self.width = max(self.width, width)
            left = {"center": -width / 2, "left": 0, "right": -width}[align]
            color = colors[min(row, len(colors) - 1)]
            for letter in shape["letters"]:
                xs = [x for line in letter["contours"] for x, _ in line]
                middle = (min(xs) + max(xs)) / 2
                spot = (left + (letter["x"] + middle) * size, 0, -row * size * gap)
                pivot = empty("letter", spot, self.root)
                moved = [[(x - middle, y) for x, y in line] for line in letter["contours"]]
                outline("glyph", moved, size, depth, paint(color), pivot, 0.008 if style == "head" else 0.0)
                self.letters.append((pivot, spot, row, len(self.letters)))

    def fit(self, width):
        """Shrinks the block so it never runs wider than this."""
        scale = min(1.0, width / self.width)
        self.root.scale = (scale,) * 3
        return self

    def land(self, t, start, step=0.022, row_gap=0.0, drop=1.4, out=None):
        """Letters drop in one after another and settle. `out` is when they pop away again."""
        for pivot, home, row, index in self.letters:
            begin = start + index * step + row * row_gap
            grow = spring(t, begin, 3.4, 9.0)
            if out is not None and t > out:
                grow *= max(0.0, 1 - ((t - out - index * 0.006) / 0.12) if t > out + index * 0.006 else 1.0)
            pivot.scale = (max(0.0, grow),) * 3
            pivot.location = (home[0], home[1], home[2] + (1 - min(1.0, grow)) * drop * self.size * 0.4)
            pivot.rotation_euler = (0, (1 - grow) * (0.5 if index % 2 else -0.5), 0)

    def bounce(self, t, beat, height=0.16, start=0.0, wave=0.05):
        """A wave of small hops on every beat, on top of where `land` left them."""
        for pivot, _, _, index in self.letters:
            x = t - start - index * wave * beat
            if x > 0:
                hop = abs(math.sin(math.pi * x / beat)) ** 1.5
                pivot.location.z += hop * height * self.size


def bolt(size, color="#acfff0", parent=None, depth=0.3):
    """The logo's bolt on its own, for when an answer strikes."""
    root = empty("bolt", parent=parent)
    outline("bolt", _outlines["logo"][1], size, depth, paint(color, 1.6), root, 0.01)
    return root


def logo(size, parent=None, body="#ffffff", bolt="#144af2", depth=0.3):
    """The brain and its bolt, as one toy."""
    root = empty("logo", parent=parent)
    brain, spark = _outlines["logo"]
    outline("brain", brain, size, depth, paint(body, 0.4), root, 0.01)
    outline("bolt", spark, size, depth * 0.5, paint(bolt, 0.4), root, 0.006, (0, -depth * 0.42, 0))
    return root
