/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
/** A phone lying on the table, showing a screen the app's own components drew. */
import { type Layer, type Moment } from "../stage.mts";
import { RADIUS, center, clamp, glide } from "./table.mts";

const WIDTH = 360;
/** Taller than any frame: its foot is always outside the picture. */
const HEIGHT = 780;
const BEZEL = 6;
const EDGE = 2.6;
const CORNER = 47;

/** Close enough to read its screen from across a room. */
const LIFE_SIZE = 2.75;

/** How much closer it comes with each beat. */
const PUSH = 0.006;

export type Mark = {
  close: { width: number; x: number; y: number };
  radius: number;
  x: number;
  y: number;
};

/** A ring of sound leaving a circle on the screen, from 0 when it starts to 1 when it's gone. */
type Pulse = { at: number; radius: number; x: number; y: number };

const ring = (out: number, style: string) =>
  `<div style="position:absolute;inset:-${out}px;border-radius:${CORNER + out}px;${style}"></div>`;

/** Brushed metal around black glass, lit from the upper left, with the shadow that light throws. */
const body = [
  ring(
    BEZEL + EDGE,
    "box-shadow:1px 1.5px 2px rgb(20 8 10/.75),4px 3.5px 5px rgb(20 8 10/.5),11px 8.5px 9px rgb(20 8 10/.42),19px 14.5px 17px rgb(20 8 10/.36)",
  ),
  ring(
    BEZEL + EDGE,
    "background:linear-gradient(126deg,#fffaf0,#d9d2c6 9%,#8f8a83 24%,#c9c3b9 46%,#77726c 70%,#b9b3aa 88%,#6a655f)",
  ),
  ring(BEZEL + 0.7, "background:#3a3733"),
  ring(BEZEL, "background:#0b0b0c;box-shadow:inset 1px 1px 1.2px rgb(255 255 255/.34)"),
].join("");

type Lying = {
  /** Bands of the screen that are still empty, from one height to another, in the screen's pixels. */
  blank?: readonly (readonly [number, number])[];
  /** The circle it opens on, large. Without one, the phone is whole from the start. */
  mark?: Mark;
  pulses?: readonly Pulse[];
  /** The beats the pull back takes, from the cut to the whole phone. */
  pull?: readonly [number, number];
  /** Where the screen's top left corner comes to rest. Without it, the circle stays where it is. */
  rest?: { x: number; y: number };
  /** How many times the screen's own size the phone ends at. */
  scale?: number;
  screen: string;
};

/** Sizes that grow by the same share each frame look like a camera moving at one speed. */
const between = (from: number, to: number, share: number) => from * (to / from) ** share;

export function phone(
  now: Moment,
  { blank = [], mark, pull = [0.5, 2], pulses = [], rest, scale: whole = LIFE_SIZE, screen }: Lying,
): Layer {
  // It never quite stops coming closer.
  const scale = whole * (1 + PUSH * now.beat);
  const share = mark ? glide(now.beat, ...pull) : 1;
  const held = center(now);
  const point = mark ?? { radius: 1, x: 0, y: 0 };
  const size = mark ? between(RADIUS / mark.radius, scale, share) : scale;

  // The app's circle starts on the film's circle, and the whole phone ends where it reads best.
  const end = rest ? { x: rest.x + point.x * scale, y: rest.y + point.y * scale } : held;
  const start = mark ? held : end;
  const x = start.x + (end.x - start.x) * share;
  const y = start.y + (end.y - start.y) * share;
  // The close-up is sharper than the screen until the phone is whole.
  const near = clamp((size / scale - 1.3) / 0.6);

  const close = mark
    ? `<img src="${now.asset(`${screen}-close`)}" style="position:absolute;left:${mark.close.x}px;top:${mark.close.y}px;width:${mark.close.width}px;opacity:${near}">`
    : "";

  const rings = pulses
    .filter(({ at }) => at > 0 && at < 1)
    .map(({ at, radius, x: left, y: top }) => {
      const reach = radius * (1 + 0.9 * at);
      return `<div style="position:absolute;left:${left - reach}px;top:${top - reach}px;width:${reach * 2}px;height:${reach * 2}px;border-radius:50%;border:${radius * 0.16 * (1 - at)}px solid rgb(9 90 170/${0.75 * (1 - at)})"></div>`;
    })
    .join("");

  const empty = blank
    .map(
      ([top, bottom]) =>
        `<div style="position:absolute;left:0;top:${top}px;width:100%;height:${bottom - top}px;background:#fff"></div>`,
    )
    .join("");

  return {
    height: HEIGHT,
    html: `${body}<div style="position:absolute;inset:0;border-radius:${CORNER}px;overflow:hidden;background:#fff"><img src="${now.asset(screen)}" style="display:block;width:${WIDTH}px">${empty}${close}${rings}<div style="position:absolute;inset:0;background:linear-gradient(118deg,rgb(255 226 178/.16),rgb(255 236 205/.05) 50%,transparent)"></div></div>`,
    id: "phone",
    origin: `${point.x}px ${point.y}px`,
    scale: size,
    width: WIDTH,
    // The page scales around `origin`, so the corner is placed as if it were still full size.
    x: x - point.x,
    y: y - point.y,
  };
}
