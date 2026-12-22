/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** One camera over the map: where it looks, from how far, and how it flies between two places. */

/** A place on the map, held at a spot of the frame. `zoom` is pixels per unit of the map. */
export type Key = {
  at: number;
  ease?: (part: number) => number;
  spot: readonly [number, number];
  x: number;
  y: number;
  zoom: number;
};

export type View = { height: number; width: number; x: number; y: number; zoom: number };
type Frame = { height: number; width: number };

/** How far the lens is from the map when one unit is one pixel. It sets how much depth shows. */
const FOCUS = 1000;
/** How much a flight climbs before it comes down: van Wijk and Nuij's measured best. */
const CLIMB = 1.35;

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (from: number, to: number, part: number) => from + (to - from) * part;
export const smooth = (part: number) => part * part * (3 - 2 * part);

/** From 0 to 1 between two beats, eased at both ends. */
export const ramp = (beat: number, from: number, to: number) =>
  smooth(clamp((beat - from) / (to - from)));

/** Leaves slowly and arrives fast, or the other way around, by how steep each end is. */
export const lean = (leave: number, arrive: number) => (part: number) => {
  const gone = part ** leave;
  return gone / (gone + (1 - part) ** arrive);
};

function center({ height, width }: Frame, { spot: [left, top], x, y, zoom }: Key): View {
  return {
    height,
    width,
    x: x - (left - width / 2) / zoom,
    y: y - (top - height / 2) / zoom,
    zoom,
  };
}

const angle = (value: number) => Math.log(Math.sqrt(value ** 2 + 1) - value);

/** The smoothest flight between two views: up while it travels, down as it lands. */
function fly(from: View, to: View, part: number): View {
  const [start, end] = [from.width / from.zoom, to.width / to.zoom];
  const [across, down] = [to.x - from.x, to.y - from.y];
  const far = Math.hypot(across, down);
  const square = CLIMB ** 2;

  if (far < start * 1e-4) {
    return { ...from, zoom: from.zoom * (to.zoom / from.zoom) ** part };
  }

  const bend = (width: number, sign: number) =>
    (end ** 2 - start ** 2 + sign * square ** 2 * far ** 2) / (2 * width * square * far);

  const [leave, land] = [angle(bend(start, 1)), angle(bend(end, -1))];
  const length = (land - leave) / CLIMB;
  const now = CLIMB * part * length + leave;

  const moved = (start / (square * far)) * (Math.cosh(leave) * Math.tanh(now) - Math.sinh(leave));

  return {
    ...from,
    x: from.x + across * moved,
    y: from.y + down * moved,
    zoom: from.width / ((start * Math.cosh(leave)) / Math.cosh(now)),
  };
}

export function look(frame: Frame, keys: readonly Key[], beat: number): View {
  const next = keys.findIndex(({ at }) => at > beat);
  const [first] = keys;
  const last = keys.at(-1);

  if (!first || !last) {
    throw new Error("A camera needs somewhere to look");
  }

  const to = keys[next];
  const from = keys[next - 1];

  if (!to || !from) {
    return center(frame, next === 0 ? first : last);
  }

  const part = (to.ease ?? smooth)((beat - from.at) / (to.at - from.at));
  return fly(center(frame, from), center(frame, to), part);
}

/** Where a point of the map lands in the frame. `rise` lifts it off the map, toward the lens. */
export function project(view: View, x: number, y: number, rise = 0) {
  const away = FOCUS / view.zoom - rise;
  const scale = FOCUS / away;

  return {
    away,
    scale,
    x: view.width / 2 + (x - view.x) * scale,
    y: view.height / 2 + (y - view.y) * scale,
  };
}
