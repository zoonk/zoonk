/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { along, box, ink, out, page, spring, words } from "../../../i-want-to/poster.mts";
import { COLORS, bend, fit, set } from "../../../i-want-to/type.mts";
import { cursor, say, shot } from "./shot.mts";

/** The answer does what it says: each letter takes longer to arrive than the last. */
const SLOW = { en: [0, 0.25, 0.75, 1.5, 2.5, 3.5], pt: [0, 0.25, 0.5, 1, 1.75, 2.5, 3.5] } as const;

export const slower = shot("slower", 5, (now) => {
  const { beat, height, pick, width } = now;
  const text = say(now).slower;
  const size = fit([text], pick(1700, 940));
  const word = set(text, size);
  const base = pick(height * 0.5 + size * 0.27, 880);
  const left = pick((width - word.width) / 2, 70);

  const letters = word.letters.map((letter, index) => {
    const at = SLOW[now.lang][index] ?? 0;
    // Later ones fall slower, each lands on its hit, and none quite stops.
    const pace = 0.3 + index * 0.12;
    const start = at - pace * 0.6;
    const part = out(along(beat, start, at + pace * 0.5));
    const lift = (1 - part) * -height * 0.8;
    const sink = Math.max(0, beat - at) * 5;

    return beat < start
      ? ""
      : ink(
          bend(letter, (x, y) => [left + x, base + y + lift + sink], 60),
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

/** When the cursor starts typing each try, and when it changes its mind. */
const TRIES = [
  { at: 1.25, gone: 3.6 },
  { at: 4.6, gone: 7.1 },
] as const;

/** The beats between two letters. */
const TYPED = 3 / 16;
const DELETED = 3 / 32;

/** How many letters of a try are on screen: typed one by one, and deleted twice as fast. */
function typed(beat: number, { at, gone }: (typeof TRIES)[number], length: number) {
  const left = Math.max(0, length - 1 - Math.floor((beat - gone) / DELETED + 1e-6));
  const written = Math.min(length, Math.floor((beat - at) / TYPED + 1e-6) + 1);
  return beat < gone ? Math.max(0, written) : left;
}

/** The sentence again. The cursor tries a goal, then another, and leaves the last one to you. */
export const close = shot("close", 11, (now) => {
  const { beat, pick } = now;
  const { tries, want, nudge } = say(now);
  const x = pick(100, 70);
  const size = fit([want], pick(1500, 900), pick(360, 400));
  const y = pick(450, 690);
  const under = fit(tries, pick(1560, 860), pick(size, 400));
  const below = y + pick(size * 0.93, 50 + under * 0.74);

  const written = tries.reduce((shown, goal, index) => {
    const moment = TRIES[index] ?? TRIES[0];
    return beat >= moment.at ? goal.slice(0, typed(beat, moment, goal.length)) : shown;
  }, "");

  const caret = written ? cursor(written, under, x, below) : cursor(want, size, x, y);
  const lit = written !== "" || beat % 1 < 0.55;
  const name = pick(96, 104);
  const address = { x: x + name * 1.35, y: pick(985, 1150) };
  const down = spring(beat + 0.1, 7);

  return {
    layers: [
      page(
        now,
        "cream",
        `${
          words(want, { size, x, y }) +
          (written ? words(written, { size: under, x, y: below }) : "") +
          (lit ? box(caret, "cobalt") : "") +
          mark(x - name * 0.08, address.y - name * 0.93, name * 1.2) +
          words("zoonk.com", { size: name, ...address })
        }<g transform="translate(0 ${(1 - down) * -300})">${words(nudge, { color: "cobalt", size: pick(96, 98), x, y: pick(135, 350) })}</g>`,
      ),
    ],
  };
});
