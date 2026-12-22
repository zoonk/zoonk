"""What everything is made of. Each material also has a plain color, for the grey block.

The photographed surfaces are CC0, from Poly Haven and ambientCG (`textures.json`), and stay outside the repository.
"""

from pathlib import Path

import bpy

PLAIN = {
    "birch": (0.62, 0.6, 0.57), "panel": (0.62, 0.6, 0.57), "stile": (0.6, 0.57, 0.53),
    "wall": (0.7, 0.68, 0.65), "floor": (0.3, 0.3, 0.3),
    "brass": (0.5, 0.48, 0.44), "steel": (0.42, 0.43, 0.45), "ball": (0.12, 0.12, 0.13),
    "glass": (0.72, 0.78, 0.8), "cobalt": (0.02, 0.09, 0.62), "black": (0.04, 0.04, 0.045),
    "ivory": (0.86, 0.85, 0.82), "ink": (0.03, 0.03, 0.03), "cork": (0.45, 0.36, 0.28),
    "felt": (0.82, 0.8, 0.76), "tape": (0.12, 0.09, 0.08), "rubber": (0.06, 0.06, 0.06),
    "maple": (0.66, 0.6, 0.52), "lip": (0.6, 0.68, 0.7), "alloy": (0.55, 0.56, 0.58),
}
MADE = {}


def get(name):
    if name not in MADE:
        look = bpy.data.materials.new(name)
        look.diffuse_color = (*PLAIN[name], 0.35 if name == "glass" else 1)
        MADE[name] = look
    return MADE[name]


SCREENS = []


def screens_off():
    """For the picture without its screens: each is a sheet of black glass that mirrors the room a little."""
    for look in SCREENS:
        look.node_tree.nodes.clear()
        out = look.node_tree.nodes.new("ShaderNodeOutputMaterial")
        glass = look.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
        glass.inputs["Base Color"].default_value = (0.002, 0.002, 0.002, 1)
        glass.inputs["Roughness"].default_value = 0.06
        # Coated, as a phone's glass is, so sunlight in it never washes the app out.
        glass.inputs["Specular IOR Level"].default_value = 0.14
        look.node_tree.links.new(glass.outputs[0], out.inputs[0])


def screens_only():
    """For the screens by themselves: everything else is black, and still covers what it stands in front of."""
    for look in bpy.data.materials:
        if look in SCREENS or not look.node_tree:
            continue
        look.node_tree.nodes.clear()
        out = look.node_tree.nodes.new("ShaderNodeOutputMaterial")
        kind = "ShaderNodeBsdfTransparent" if look.name in ("glass", "lip") else "ShaderNodeEmission"
        plain = look.node_tree.nodes.new(kind)
        if kind == "ShaderNodeEmission":
            plain.inputs["Strength"].default_value = 0
        look.node_tree.links.new(plain.outputs[0], out.inputs[0])


def screen(name, picture):
    """A lit screen showing one picture. The final draws them in a pass of their own, one per language."""
    look = bpy.data.materials.new(name)
    look.diffuse_color = (1, 1, 1, 1)
    tree = look.node_tree
    tree.nodes.clear()
    light = tree.nodes.new("ShaderNodeEmission")
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(light.outputs[0], out.inputs[0])
    image = tree.nodes.new("ShaderNodeTexImage")
    image.image = picture
    image.extension = "EXTEND"
    tree.links.new(image.outputs[0], light.inputs[0])
    tree.nodes.active = image
    MADE[name] = look
    SCREENS.append(look)
    return look


class Paint:
    """Shorthand for one material's nodes."""

    def __init__(self, name, folder):
        self.tree = get(name).node_tree
        self.tree.nodes.clear()
        self.folder = Path(folder)
        self.surface = self.add("BsdfPrincipled")
        self.link(self.surface.outputs[0], self.add("OutputMaterial").inputs[0])

    def add(self, kind, **settings):
        node = self.tree.nodes.new(f"ShaderNode{kind}")
        for name, value in settings.items():
            setattr(node, name, value)
        return node

    def link(self, out, into):
        self.tree.links.new(out, into)

    def set(self, **values):
        for name, value in values.items():
            self.surface.inputs[name.replace("_", " ")].default_value = value
        return self

    def math(self, kind, a, b):
        node = self.add("Math", operation=kind)
        for i, value in enumerate((a, b)):
            if isinstance(value, (int, float)):
                node.inputs[i].default_value = value
            else:
                self.link(value, node.inputs[i])
        return node.outputs[0]

    def scale(self, value, low, high, a=0.0, b=1.0):
        node = self.add("MapRange")
        self.link(value, node.inputs[0])
        for i, limit in enumerate((a, b, low, high), 1):
            node.inputs[i].default_value = limit
        return node.outputs[0]

    def spot(self, size, turn=(0, 0, 0), stretch=(1, 1, 1), loose=True):
        """Where on a part a texture lands: its own space, moved for each part so no two are the same."""
        place = self.add("Mapping")
        place.inputs["Rotation"].default_value = turn
        place.inputs["Scale"].default_value = tuple(s / size for s in stretch)
        here = self.add("TexCoord").outputs["Object"]
        if loose:
            shift = self.add("VectorMath", operation="MULTIPLY_ADD")
            self.link(self.add("ObjectInfo").outputs["Random"], shift.inputs[0])
            shift.inputs[1].default_value = (371.0, 517.0, 233.0)
            self.link(here, shift.inputs[2])
            here = shift.outputs[0]
        self.link(here, place.inputs[0])
        return place.outputs[0]

    def picture(self, file, where, plain=True):
        node = self.add("TexImage", projection="BOX", projection_blend=0.15)
        node.image = bpy.data.images.load(str(self.folder / file), check_existing=True)
        if plain:
            node.image.colorspace_settings.name = "Non-Color"
        self.link(where, node.inputs[0])
        return node.outputs[0]

    def noise(self, where, scale=1.0, detail=4.0):
        node = self.add("TexNoise")
        node.inputs["Scale"].default_value, node.inputs["Detail"].default_value = scale, detail
        self.link(where, node.inputs["Vector"])
        return node.outputs[0]

    def bump(self, height, strength, distance=0.01):
        node = self.add("Bump")
        node.inputs["Strength"].default_value, node.inputs["Distance"].default_value = strength, distance
        self.link(height, node.inputs["Height"])
        self.link(node.outputs[0], self.surface.inputs["Normal"])

    def grade(self, color, hue=0.5, strength=1.0, value=1.0):
        node = self.add("HueSaturation")
        node.inputs["Hue"].default_value = hue
        node.inputs["Saturation"].default_value = strength
        node.inputs["Value"].default_value = value
        self.link(color, node.inputs["Color"])
        return node.outputs[0]

    def color(self, out):
        self.link(out, self.surface.inputs["Base Color"])

    def rough(self, out):
        self.link(out, self.surface.inputs["Roughness"])


QUARTER = 1.5708
PRINTS = "Fingerprints002/Fingerprints002_2K-JPG_Roughness.jpg"
SCUFFS = "Scratches003/Scratches003_2K-JPG_Color.jpg"


def wood(name, folder, size, turn, value, strength, hue, low, high, edge=False):
    p = Paint(name, folder)
    where = p.spot(size, turn)
    grain = p.grade(p.picture("oak_veneer_03_Diffuse.jpg", where, False), hue, strength, value)
    # Birch is more golden than the sheet that was photographed.
    warm = p.add("Mix", data_type="RGBA", blend_type="MULTIPLY")
    warm.inputs[0].default_value = 1
    p.link(grain, warm.inputs[6])
    warm.inputs[7].default_value = (0.89, 0.88, 0.78, 1)
    grain = warm.outputs[2]
    # Slow changes in tone, as sheets of birch have.
    drift = p.scale(p.noise(p.spot(60, stretch=(0.4, 1, 1)), 1.0, 2.0), 0.88, 1.1, 0.3, 0.7)
    tone = p.add("Mix", data_type="RGBA", blend_type="MULTIPLY")
    tone.inputs[0].default_value = 1
    p.link(grain, tone.inputs[6])
    shade = p.add("CombineColor")
    for i in range(3):
        p.link(drift, shade.inputs[i])
    p.link(shade.outputs[0], tone.inputs[7])
    out = tone.outputs[2]
    if edge:
        # A sheet's cut sides show its layers. Only its top and bottom show the face.
        split = p.add("SeparateXYZ")
        p.link(p.add("TexCoord").outputs["Object"], split.inputs[0])
        layers = p.add("Math", operation="PINGPONG")
        p.link(split.outputs[2], layers.inputs[0])
        layers.inputs[1].default_value = 0.15
        dark = p.scale(layers.outputs[0], 0.42, 1.0, 0.055, 0.095)
        normal = p.add("SeparateXYZ")
        p.link(p.add("TexCoord").outputs["Normal"], normal.inputs[0])
        upright = p.scale(p.math("ABSOLUTE", normal.outputs[2], 0), 1.0, 0.0, 0.3, 0.7)
        cut = p.add("Mix", data_type="RGBA", blend_type="MULTIPLY")
        p.link(upright, cut.inputs[0])
        p.link(out, cut.inputs[6])
        band = p.add("CombineColor")
        p.link(dark, band.inputs[0]), p.link(p.math("POWER", dark, 1.25), band.inputs[1]), p.link(p.math("POWER", dark, 1.6), band.inputs[2])
        p.link(band.outputs[0], cut.inputs[7])
        out = cut.outputs[2]
    p.color(out)
    p.rough(p.scale(p.picture("oak_veneer_03_Rough.jpg", where), low, high, 0.2, 0.8))
    p.bump(p.picture("oak_veneer_03_Displacement.jpg", where), 0.35, 0.02)
    p.set(Coat_Weight=0.12, Coat_Roughness=0.35)
    return p


def metal(name, folder, color, low, high, brush=0.0, marks=0.5):
    p = Paint(name, folder).set(Metallic=1.0)
    prints = p.picture(PRINTS, p.spot(9))
    scuffs = p.picture(SCUFFS, p.spot(14, (0.4, 0.2, 0.9)))
    worn = p.math("ADD", p.math("MULTIPLY", prints, marks), p.math("MULTIPLY", scuffs, 1 - marks))
    p.rough(p.scale(worn, low, high, 0.15, 0.75))
    # Handled metal darkens a little where it's touched.
    tone = p.add("Mix", data_type="RGBA")
    p.link(p.scale(p.noise(p.spot(5), 1.0, 5.0), 0.0, 1.0, 0.35, 0.7), tone.inputs[0])
    tone.inputs[6].default_value = (*color, 1)
    tone.inputs[7].default_value = (*(c * f for c, f in zip(color, (0.82, 0.76, 0.68))), 1)
    p.color(tone.outputs[2])
    if brush:
        # Fine lines along the part, from the wheel that finished it.
        p.bump(p.noise(p.spot(0.05, stretch=(0.02, 1, 1)), 1.0, 3.0), brush, 0.004)
    return p


def glass(folder):
    """Thin glass: what's behind it shows through, darker where it's seen edge on, under a clear reflection."""
    p = Paint("glass", folder)
    clear, shine, mix = p.add("BsdfTransparent"), p.add("BsdfGlossy"), p.add("MixShader")
    facing = p.add("LayerWeight")
    facing.inputs[0].default_value = 0.5
    # The longer the way through the glass, the more green stays behind.
    tint = p.add("Mix", data_type="RGBA")
    p.link(p.math("POWER", facing.outputs["Facing"], 4.0), tint.inputs[0])
    tint.inputs[6].default_value, tint.inputs[7].default_value = (0.99, 0.995, 0.992, 1), (0.66, 0.76, 0.71, 1)
    p.link(tint.outputs[2], clear.inputs[0])
    prints = p.picture(PRINTS, p.spot(16))
    p.link(p.scale(prints, 0.012, 0.09, 0.35, 0.95), shine.inputs["Roughness"])
    fresnel = p.add("Fresnel")
    fresnel.inputs[0].default_value = 1.5
    ray = p.add("LightPath")
    # Fingers leave a little more shine than the glass itself. A shadow ray only meets the tint.
    much = p.math("MULTIPLY", p.math("ADD", fresnel.outputs[0], p.scale(prints, 0.0, 0.012, 0.4, 0.95)), p.math("SUBTRACT", 1, ray.outputs["Is Shadow Ray"]))
    # Only the side a ray comes in by shines.
    much = p.math("MULTIPLY", much, p.math("SUBTRACT", 1, p.add("NewGeometry").outputs["Backfacing"]))
    p.link(much, mix.inputs[0])
    p.link(clear.outputs[0], mix.inputs[1])
    p.link(shine.outputs[0], mix.inputs[2])
    p.link(mix.outputs[0], next(n for n in p.tree.nodes if n.type == "OUTPUT_MATERIAL").inputs[0])
    lip = Paint("lip", folder).set(Transmission_Weight=1.0, IOR=1.5, Base_Color=(0.93, 0.97, 0.95, 1), Roughness=0.0)
    return lip


def real(folder):
    """Gives every material its real surface."""
    wood("birch", folder, 62, (0, 0, QUARTER), 1.0, 1.0, 0.5, 0.32, 0.6, True)
    wood("panel", folder, 62, (0, 0, QUARTER), 0.98, 1.0, 0.5, 0.36, 0.62)
    wood("stile", folder, 70, (0, QUARTER, 0), 0.92, 1.05, 0.5, 0.34, 0.6)
    wood("wall", folder, 150, (0, QUARTER, 0), 0.95, 1.0, 0.5, 0.5, 0.75)
    wood("maple", folder, 30, (0, QUARTER, 0), 0.98, 1.1, 0.49, 0.3, 0.5)
    Paint("floor", folder).set(Base_Color=(0.05, 0.04, 0.034, 1), Roughness=0.6)
    metal("brass", folder, (0.57, 0.46, 0.29), 0.24, 0.5, 0.3)
    metal("steel", folder, (0.55, 0.56, 0.57), 0.16, 0.4, 0.16)
    metal("alloy", folder, (0.74, 0.75, 0.75), 0.42, 0.62, 0.35, 0.2)
    ball = metal("ball", folder, (0.75, 0.74, 0.72), 0.035, 0.16, 0.0, 0.8)
    ball.set(Metallic=1.0)
    glass(folder)
    cobalt = Paint("cobalt", folder).set(Base_Color=(0.0, 0.055, 0.46, 1), Coat_Weight=0.25, Coat_Roughness=0.2)
    cobalt.rough(cobalt.scale(cobalt.picture(PRINTS, cobalt.spot(10)), 0.32, 0.52, 0.2, 0.8))
    cobalt.bump(cobalt.noise(cobalt.spot(0.09), 1.0, 2.0), 0.12, 0.006)
    black = Paint("black", folder).set(Base_Color=(0.004, 0.004, 0.005, 1), Specular_IOR_Level=0.5)
    black.rough(black.scale(black.picture(PRINTS, black.spot(13)), 0.03, 0.2, 0.3, 0.9))
    ivory = Paint("ivory", folder).set(Base_Color=(0.5, 0.46, 0.385, 1), Subsurface_Weight=0.08, Subsurface_Scale=0.15, Coat_Weight=0.15)
    ivory.rough(ivory.scale(ivory.picture(SCUFFS, ivory.spot(9)), 0.28, 0.5, 0.2, 0.8))
    Paint("ink", folder).set(Base_Color=(0.012, 0.011, 0.01, 1), Roughness=0.55)
    cork = Paint("cork", folder).set(Roughness=0.85)
    where = cork.spot(9)
    cork.color(cork.grade(cork.picture("Cork004/Cork004_2K-JPG_Color.jpg", where, False), 0.525, 0.8, 0.8))
    cork.bump(cork.picture("Cork004/Cork004_2K-JPG_Displacement.jpg", where), 0.8, 0.05)
    felt = Paint("felt", folder).set(Base_Color=(0.80, 0.76, 0.68, 1), Roughness=0.95, Sheen_Weight=0.5, Sheen_Roughness=0.4)
    # Pressed wool: a soft lumpy surface under short fibers.
    fibers = felt.math("ADD", felt.picture("Fabric034/Fabric034_2K-JPG_Displacement.jpg", felt.spot(2.2)), felt.math("MULTIPLY", felt.noise(felt.spot(0.05), 1.0, 6.0), 0.6))
    felt.bump(fibers, 1.0, 0.05)
    tape = Paint("tape", folder).set(Base_Color=(0.035, 0.016, 0.009, 1))
    tape.rough(tape.scale(tape.noise(tape.spot(0.3), 1.0, 3.0), 0.2, 0.42))
    rubber = Paint("rubber", folder).set(Base_Color=(0.014, 0.013, 0.012, 1), Roughness=0.55)
    rubber.bump(rubber.noise(rubber.spot(0.05), 1.0, 2.0), 0.25, 0.01)
