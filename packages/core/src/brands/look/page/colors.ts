const CHANNEL_BASE = 16;
const OPAQUE = 255;
const LUMINANCE = { blue: 0.0722, green: 0.7152, red: 0.2126 };
const SRGB = { gamma: 2.4, knee: 0.04045, offset: 0.055, slope: 12.92 };
const GLARE = 0.05;

export type Painted = { alpha: number; hex: string };

/** Any color a stylesheet can write, as `#rrggbb` and how much of it shows. */
export function createPainter(): (value: string) => Painted {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const brush = canvas.getContext("2d", { willReadFrequently: true });
  const known = new Map<string, Painted>();

  return (value) => {
    const seen = known.get(value);

    if (seen || !brush) {
      return seen ?? { alpha: 0, hex: "#ffffff" };
    }

    brush.clearRect(0, 0, 1, 1);
    // One the browser can't read leaves the last color on the brush.
    brush.fillStyle = "transparent";
    brush.fillStyle = value;
    brush.fillRect(0, 0, 1, 1);

    const [red = 0, green = 0, blue = 0, alpha = 0] = brush.getImageData(0, 0, 1, 1).data;

    const hex = [red, green, blue]
      .map((part) => part.toString(CHANNEL_BASE).padStart(2, "0"))
      .join("");

    const painted = { alpha: alpha / OPAQUE, hex: `#${hex}` };
    known.set(value, painted);
    return painted;
  };
}

function channelsOf(hex: string): number[] {
  return (hex.match(/[\da-f]{2}/gu) ?? []).map((part) => Number.parseInt(part, CHANNEL_BASE));
}

/** How far a color is from gray, from 0 to 255. */
export function tintOf(hex: string): number {
  const channels = channelsOf(hex);
  return Math.max(...channels) - Math.min(...channels);
}

function lightOf(hex: string): number {
  const [red = 0, green = 0, blue = 0] = channelsOf(hex).map((part) => {
    const share = part / OPAQUE;

    return share <= SRGB.knee
      ? share / SRGB.slope
      : ((share + SRGB.offset) / (1 + SRGB.offset)) ** SRGB.gamma;
  });

  return LUMINANCE.red * red + LUMINANCE.green * green + LUMINANCE.blue * blue;
}

export function contrastOf(one: string, other: string): number {
  const [first, second] = [lightOf(one), lightOf(other)];
  return (Math.max(first, second) + GLARE) / (Math.min(first, second) + GLARE);
}
