/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** A star opened into a round window on the app, and what sits over the map: cards, words, a touch. */
import { type Layer, type Moment } from "../stage.mts";
import { clamp, mix, ramp, smooth } from "./camera.mts";
import { INK, RED } from "./sky.mts";

export type Spot = { x: number; y: number };

/** Placed by what it shows. The circle around that can sit lower or to a side, and run out of the frame. */
export type Lens = Spot & {
  /** How far the circle's center ends up from the content's. */
  eye: Spot;
  /** Where on the rim the red sweep starts, in degrees: the side the frame shows. */
  from: number;
  /** How open it is, from 0 to 1. */
  open: number;
  radius: number;
  /** Grows with the camera, so the window belongs to the map. */
  scale: number;
};

/** A picture inside a window, placed from the window's center. */
type Piece = { height: number; id: string; src: string; width: number; x: number; y: number };

const FULL = Math.PI * 2;

/** The circle's center in the frame. It moves out as the window opens. */
export const eyeOf = ({ eye, open, scale, x, y }: Lens): Spot => ({
  x: x + eye.x * open * scale,
  y: y + eye.y * open * scale,
});

/** The window's own layers move and grow as one around its center. */
function within(lens: Lens, { height, id, width, x, y }: Omit<Piece, "src">, html: string): Layer {
  return {
    clip: `circle(${(lens.radius * lens.open).toFixed(1)}px at ${(lens.eye.x * lens.open - x).toFixed(1)}px ${(lens.eye.y * lens.open - y).toFixed(1)}px)`,
    height,
    html,
    id,
    origin: `${-x}px ${-y}px`,
    scale: lens.scale,
    width,
    x: lens.x + x,
    y: lens.y + y,
  };
}

export const panel = (
  lens: Lens,
  { color, radius = 0, ...box }: Omit<Piece, "src"> & { color: string; radius?: number },
) =>
  within(
    lens,
    box,
    `<div style="height:${box.height}px;border-radius:${radius}px;background:${color}"></div>`,
  );

export const piece = (lens: Lens, { src, ...box }: Piece) =>
  within(lens, box, `<img src="${src}">`);

/** The window's rim: a dial that turns with the music, and a red sweep once the answer is right. */
export function rim(now: Moment, lens: Lens, done: number) {
  if (lens.open <= 0) {
    return "";
  }

  const { x, y } = eyeOf(lens);
  const size = lens.radius * lens.open * lens.scale;
  const ticks = Math.round(size / 40) * 8;

  const dial = Array.from({ length: ticks }, (_, index) => {
    const angle = (index / ticks) * FULL + now.beat * 0.03;
    const [near, far] = [size + 20, size + (index % 8 === 0 ? 46 : 32)];

    return `M${(x + Math.cos(angle) * near).toFixed(1)} ${(y + Math.sin(angle) * near).toFixed(1)}L${(x + Math.cos(angle) * far).toFixed(1)} ${(y + Math.sin(angle) * far).toFixed(1)}`;
  }).join("");

  const around = FULL * (size + 8);

  return `<g fill="none" stroke="${INK}" opacity="${clamp(lens.open * 2)}"><circle cx="${x}" cy="${y}" r="${size}" stroke-width="3"/><path d="${dial}" stroke-width="2" opacity=".5"/></g>${done > 0 ? `<circle cx="${x}" cy="${y}" r="${size + 8}" fill="none" stroke="${RED}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${around * done} ${around}" transform="rotate(${lens.from - done * 180} ${x} ${y})"/>` : ""}`;
}

type Touch = Spot & { at: number };

/** Where a fingertip is that has to be at each spot on its beat. It travels late and arrives on time. */
export function travel(beat: number, touches: readonly Touch[], quick = 0.8): Spot {
  const next = touches.findIndex(({ at }) => at > beat);
  const from = touches[next - 1] ?? touches.at(next === 0 ? 0 : -1);
  const to = touches[next];

  if (!from || !to || next === 0) {
    return from ?? { x: 0, y: 0 };
  }

  const part = ramp(beat, Math.max(Math.min(from.at + 0.08, to.at - 0.02), to.at - quick), to.at);
  return { x: mix(from.x, to.x, part), y: mix(from.y, to.y, part) };
}

/** The learner: one red dot, and a ring that spreads from the spot it last pressed. */
export function dot(spot: Spot, size: number, press?: { since: number; spot: Spot }) {
  const since = press?.since ?? Number.POSITIVE_INFINITY;
  const down = Math.exp(-(((since - 0.04) / 0.14) ** 2));
  const spread = clamp(since / 0.7);

  const wave =
    press && spread < 1
      ? `<circle cx="${press.spot.x}" cy="${press.spot.y}" r="${size * (1 + 2.6 * smooth(spread))}" fill="none" stroke="${RED}" stroke-width="${6 * (1 - spread) + 1}" opacity="${1 - spread}"/>`
      : "";

  return `${wave}<circle cx="${spot.x}" cy="${spot.y}" r="${size * (1 - down * 0.3)}" fill="${RED}"/>`;
}

export const drawing = ({ height, width }: Moment, id: string, body: string): Layer => ({
  height,
  html: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block;font-family:Geist">${body}</svg>`,
  id,
  width,
  x: 0,
  y: 0,
});

type Words = Spot & {
  align?: "center" | "left" | "right";
  color: string;
  id: string;
  on: readonly number[] | number;
  out?: number;
  size: number;
};

/** Words that come up one at a time and leave together. `x` is their left, middle or right edge. */
export function words(
  { beat }: Moment,
  text: string,
  { align = "left", color, id, on, out = Number.POSITIVE_INFINITY, size, x, y }: Words,
): Layer[] {
  const gone = ramp(beat, out, out + 0.7);
  const first = typeof on === "number" ? on : (on[0] ?? 0);

  if (gone >= 1 || beat < first) {
    return [];
  }

  let index = -1;

  const lines = text.split("\n").map((line) => {
    const shown = line.split(" ").map((word) => {
      index += 1;
      const at = typeof on === "number" ? on + index * 0.25 : (on[index] ?? on.at(-1) ?? 0);
      const here = 1 - (1 - clamp((beat - at) / 0.5)) ** 3;
      return `<span style="display:inline-block;opacity:${here.toFixed(3)};transform:translateY(${((1 - here) * 0.3).toFixed(3)}em)">${word}</span>`;
    });

    return `<div>${shown.join(" ")}</div>`;
  });

  const width = 3000;
  const shift = { center: width / 2, left: 0, right: width }[align];

  return [
    {
      html: `<div style="text-align:${align}"><div style="display:inline-block;text-align:${align === "right" ? "left" : align};font-weight:700;letter-spacing:-.045em;line-height:1.02;white-space:nowrap;font-size:${size}px;color:${color}">${lines.join("")}</div></div>`,
      id,
      opacity: 1 - gone,
      width,
      x: x - shift,
      y,
    },
  ];
}
