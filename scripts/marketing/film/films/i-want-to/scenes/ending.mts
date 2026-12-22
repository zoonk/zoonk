/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { along, box, ink, out, page, spring, words } from "../../../i-want-to/poster.mts";
import { COLORS, bend, fit, set } from "../../../i-want-to/type.mts";
import { cursor, opening, say, shot } from "./shot.mts";

/** The answer does what it says: each letter takes longer to arrive than the last. */
const SLOW = {
  en: [0, 0.25, 0.6, 1.1, 1.8, 2.8],
  pt: [0, 0.2, 0.45, 0.85, 1.4, 2.15, 3.1],
} as const;

export const slower = shot("slower", 5, (now) => {
  const { beat, height, pick, width } = now;
  const text = say(now).slower;
  const size = fit([text], pick(1700, 900));
  const word = set(text, size);
  const by = pick(1, 2.4);
  const base = pick(height * 0.5 + size * 0.27, 1080);
  const left = pick((width - word.width) / 2, 90);

  const letters = word.letters.map((letter, index) => {
    const at = SLOW[now.lang][index] ?? 0;
    // Later ones fall slower, and none quite stops.
    const pace = 0.35 + index * 0.17;
    const part = out(along(beat, at - 0.05, at + pace));
    const lift = (1 - part) * -height * 0.8;
    const sink = Math.max(0, beat - at) * 5;

    return beat < at - 0.05
      ? ""
      : ink(
          bend(
            letter,
            (x, y) => [left + x, base + y * by * (1 + 0.5 * (1 - part)) + lift + sink],
            60,
          ),
          index === word.letters.length - 1 ? "cobalt" : "cream",
        );
  });

  return { layers: [page(now, "ink", letters.join(""))] };
});

const icon = readFileSync(
  join(import.meta.dirname, "../../../../../../apps/main/src/app/icon.svg"),
  "utf8",
);

const [brain = "", bolt = ""] = [
  ...icon.matchAll(/<path d="(?<path>[^"]+)" fill="#(?:171717|fff)"/gu),
].map(({ groups }) => groups?.path ?? "");

const mark = (x: number, y: number, size: number) =>
  `<g transform="translate(${x} ${y}) scale(${size / 1024})"><path d="${brain}" fill="${COLORS.ink}"/><path d="${bolt}" fill="${COLORS.cream}"/></g>`;

/** The first frame again, with nothing after it but the cursor, keeping the beat. */
export const close = shot("close", 10, (now) => {
  const { beat, pick } = now;
  const { rows, size, x, y } = opening(now);
  const last = cursor(rows.at(-1) ?? "", size, x, y + (rows.length - 1) * size * 0.95);
  // It waits on the beat, then twice as fast: your turn.
  const pace = beat >= 6 && beat < 8 ? 2 : 1;
  const blink = (beat * pace) % 1;
  const lit = blink < 0.55;
  const kick = lit ? 1 + 0.06 * (1 - out(along(blink, 0, 0.4))) : 1;
  const name = pick(96, 104);
  const up = spring(beat - 1, 7);
  const address = { x: x + name * 1.35, y: pick(945, 1235) };
  const nudge = say(now).nudge;
  const hint = pick(96, 98);
  const down = spring(beat - 3, 7);

  return {
    layers: [
      page(
        now,
        "cream",
        rows.map((row, index) => words(row, { size, x, y: y + index * size * 0.95 })).join("") +
          (lit ? box({ ...last, height: last.height * kick }, "cobalt") : "") +
          (beat >= 1
            ? `<g transform="translate(0 ${(1 - up) * 260})">${mark(x - name * 0.08, address.y - name * 0.93, name * 1.2)}${words(
                "zoonk.com",
                { size: name, ...address },
              )}</g>`
            : "") +
          (beat >= 3
            ? `<g transform="translate(0 ${(1 - down) * -300})">${words(nudge, { color: "cobalt", size: hint, x, y: pick(190, 370) })}</g>`
            : ""),
      ),
    ],
  };
});
