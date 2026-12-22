/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import { along, clamp, disc, into, out, page, words } from "../../../i-want-to/poster.mts";
import { COLORS, type Word, fit, inked, set } from "../../../i-want-to/type.mts";
import { type Moment } from "../../../stage.mts";
import { corner, holeAt, say, shot } from "./shot.mts";

type Bubble = { at: number; full: boolean; x: number; y: number };

const sheets = new Map<string, Bubble[]>();

/** The answer sheet: which bubbles spell the exam, and when the pencil gets to each. */
function sheet(now: Moment, cell: number, top: number) {
  const { height, lang, pick, width } = now;
  const key = `${lang}${width}`;
  const known = sheets.get(key);

  if (known) {
    return known;
  }

  const text = say(now).exam.name;
  const size = fit([text], pick(1640, 960));
  const word: Word = set(text, size);
  const left = (width - word.width) / 2;
  // A tall frame gets tall letters, and so does a word with few capitals.
  const stretch = pick(lang === "en" ? 1 : 1.4, 2.6);
  const base = pick(height - 105, top + 900);
  const columns = Math.floor(width / cell);
  const rows = Math.floor((height - top) / cell);

  const made = Array.from({ length: columns * rows }, (_, index) => {
    const x = ((index % columns) + 0.5) * cell + (width - columns * cell) / 2;
    const y = top + (Math.floor(index / columns) + 0.5) * cell;
    const full = inked(word, x - left, (y - base) / stretch);
    const across = (x - left) / word.width;
    const scrawl = (Math.sin(x * 12.9 + y * 78.2) * 43_758.5) % 1;
    return { at: -0.22 + across * 1.5 + Math.abs(scrawl) * 0.12, full, x, y };
  });

  sheets.set(key, made);
  return made;
}

export const exam = shot("exam", 4, (now) => {
  const { beat, pick } = now;
  const { x, y, size } = corner(now);
  const cell = pick(40, 27);
  const rows = pick([`${say(now).want} ${say(now).exam.ask}`], [say(now).want, say(now).exam.ask]);
  const center = holeAt(now);
  const fall = along(beat, 2.9, 4);

  const bubbles = sheet(now, cell, pick(270, 640)).map((bubble) => {
    const filled = bubble.full ? out(along(beat, bubble.at, bubble.at + 0.16)) : 0;
    const [dx, dy] = [bubble.x - center.x, bubble.y - center.y];
    const far = Math.hypot(dx, dy);
    // Whatever is nearest falls first, turning as it goes.
    const pull = into(clamp(fall * 1.9 - far / 1500));
    const turn = pull * 2.4 + Math.atan2(dy, dx);
    const px = center.x + Math.cos(turn) * far * (1 - pull);
    const py = center.y + Math.sin(turn) * far * (1 - pull);
    const radius = cell * 0.36 * (1 - pull * 0.5);

    return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${radius.toFixed(1)}" fill="none" stroke="#aeaa9d" stroke-width="2"/>${
      filled > 0
        ? `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(radius * 1.12 * filled).toFixed(1)}" fill="${COLORS.ink}"/>`
        : ""
    }`;
  });

  return {
    layers: [
      page(
        now,
        "cream",
        rows.map((row, index) => words(row, { size, x, y: y + index * size * 0.98 })).join("") +
          bubbles.join("") +
          disc(center.x, center.y, into(fall) * 120, "ink"),
      ),
    ],
  };
});
