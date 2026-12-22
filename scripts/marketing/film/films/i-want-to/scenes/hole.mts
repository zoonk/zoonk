/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import {
  along,
  both,
  box,
  disc,
  ink,
  into,
  mix,
  out,
  page,
  words,
} from "../../../i-want-to/poster.mts";
import { COLORS, type Letter, type Point, bend, set } from "../../../i-want-to/type.mts";
import { type Moment } from "../../../stage.mts";
import { corner, cursor, holeAt, say, shot } from "./shot.mts";

/** Rows of the goal, running past and bent into the hole. */
function pulled(now: Moment, hole: { radius: number; x: number; y: number }, eaten: number) {
  const { beat, height, pick, width } = now;
  const size = pick(146, 150);
  const gap = size * 0.93;
  const text = `${say(now).hole} `;
  const word = set(text, size);
  const step = word.width + size * 0.2;
  const turn = 0.25 + out(along(beat, 0.1, 3.2)) * 1.5;
  const first = -3;
  const count = Math.ceil(height / gap) + 6;

  const place = (x: number, y: number): Point => {
    const [dx, dy] = [x - hole.x, y - hole.y];
    const flat = Math.hypot(dx, dy) || 1;
    const far = Math.sqrt(Math.max(0, flat * flat + hole.radius ** 2 - eaten));
    const angle = Math.atan2(dy, dx) + turn * (hole.radius / Math.max(far, hole.radius)) ** 1.7;
    return [hole.x + Math.cos(angle) * far, hole.y + Math.sin(angle) * far];
  };

  const seen = (letter: Letter, left: number, y: number) => {
    const [x, py] = place(left + letter.x + letter.width / 2, y - size * 0.3);
    const inside = Math.hypot(x - hole.x, py - hole.y) < hole.radius * 0.7;
    return !inside && x > -size && x < width + size && py > -size && py < height + size;
  };

  return Array.from({ length: count }, (_, row) => {
    const y = (row + first) * gap + size * 0.8;
    const shift = ((row * 0.37) % 1) * step + beat * 60 * (row % 2 ? 1 : -1);

    return Array.from({ length: Math.ceil(width / step) + 3 }, (__, copy) => {
      const left = (copy - 1) * step - shift + (row % 2 ? 0 : step * 0.4);

      return word.letters
        .filter((letter) => letter.char !== " " && seen(letter, left, y))
        .map((letter) => bend(letter, (x, py) => place(left + x, y + py), 18))
        .join("");
    }).join("");
  }).join("");
}

export const hole = shot("hole", 4, (now) => {
  const { beat, height, pick, width } = now;
  const at = holeAt(now);
  const swallow = into(along(beat, 3, 4));
  const grown = mix(120, pick(270, 300), out(along(beat, 0, 1.1))) + Math.sin(beat * 4) * 5;
  const radius = grown + swallow * Math.hypot(width, height);
  const eaten = beat * beat * 40_000;
  const to = corner(now);
  const text = say(now).want;
  const small = (grown * 1.5) / set(text, 1).width;
  const go = both(along(beat, 3.1, 4));
  const size = mix(small, to.size, go);

  return {
    layers: [
      page(
        now,
        "cream",
        (swallow < 0.98 ? ink(pulled(now, { ...at, radius }, eaten)) : "") +
          disc(at.x, at.y, radius, "ink") +
          (swallow < 0.98
            ? `<circle cx="${at.x}" cy="${at.y}" r="${radius + 4}" fill="none" stroke="${COLORS.cobalt}" stroke-width="14"/>`
            : "") +
          words(text, {
            color: "cream",
            size,
            x: mix(at.x - grown * 0.75, to.x, go),
            y: mix(at.y + small * 0.27, to.y, go),
          }),
      ),
    ],
  };
});

/** The still a feed shows: the hole at its widest, with the sentence waiting inside it. */
export const cover = shot("cover", 1, (now) => {
  const { height, pick, width } = now;
  const at = { radius: pick(455, 440), x: width / 2, y: height / 2 };
  const text = say(now).want;
  const size = (at.radius * 1.42) / set(text, 1).width;
  const left = at.x - at.radius * 0.77;
  const base = at.y + size * 0.27;

  return {
    layers: [
      page(
        now,
        "cream",
        `${
          ink(pulled({ ...now, beat: 2 }, at, 90_000)) + disc(at.x, at.y, at.radius, "ink")
        }<circle cx="${at.x}" cy="${at.y}" r="${at.radius + 6}" fill="none" stroke="${COLORS.cobalt}" stroke-width="20"/>${words(
          text,
          { color: "cream", size, x: left, y: base },
        )}${box(cursor(text, size, left, base), "cobalt")}`,
      ),
    ],
  };
});
