/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import {
  along,
  both,
  box,
  ink,
  into,
  mix,
  page,
  spring,
  words,
} from "../../../i-want-to/poster.mts";
import { COLORS, type Point, bend, fit, set } from "../../../i-want-to/type.mts";
import { type Moment } from "../../../stage.mts";
import { block, corner, cursor, opening, say, shot, want } from "./shot.mts";

/** Half the height of a small letter, in its own size: where a note's middle is. */
const X_MIDDLE = 0.27;

/** The staves: how far apart their lines are, and where each middle one sits. The first ones hold the words. */
const STAFF = {
  tall: { gap: 80, middles: [650, 1050, 1450, 1850] },
  wide: { gap: 138, middles: [650] },
};

/** The cursor lies down and becomes the staff's middle line while the words go to their corner. */
export const start = shot("start", 3, (now) => {
  const { beat, width } = now;
  const { rows, size, x, y } = opening(now);
  const to = corner(now);
  const part = both(along(beat, 2, 2.75));
  const last = rows.at(-1) ?? "";
  const caret = cursor(last, size, x, y + (rows.length - 1) * size * 0.95);
  const [middle = 0] = now.pick(STAFF.wide, STAFF.tall).middles;
  const lie = both(along(beat, 2.05, 2.85));
  const lit = beat % 1 < 0.55 || beat >= 2;
  const ask = now.pick([say(now).ask], say(now).askTall.split("\n"));
  const small = fit(ask, now.pick(1100, 700), now.pick(100, 100));
  const gone = into(along(beat, 1.95, 2.4)) * -700;

  const moved = rows.map((row, index) => {
    const before = index === 0 ? 0 : set(`${rows[0] ?? ""} `, to.size).width - to.size * 0.045;

    return words(row, {
      size: mix(size, to.size, part),
      x: mix(x, to.x + before, part),
      y: mix(y + index * size * 0.95, to.y, part),
    });
  });

  return {
    layers: [
      page(
        now,
        "cream",
        ask
          .map((row, index) =>
            words(row, {
              size: small,
              x,
              y: now.pick(now.lang === "en" ? 190 : 160, 325) + index * small * 1.05 + gone,
            }),
          )
          .join("") +
          moved.join("") +
          (lit
            ? box(
                {
                  height: mix(caret.height, 7, lie),
                  width: mix(caret.width, width, into(lie)),
                  x: mix(caret.x, 0, into(lie)),
                  y: mix(caret.y, middle, lie),
                },
                "cobalt",
              )
            : ""),
      ),
    ],
  };
});

/**
 * The opening of Ode to Joy in G, in steps from the staff's middle line (B B C D D C B A G G A B). It
 * has a note for each letter of "read music" and of "ler partitura", played at these beats.
 */
const TUNE = [0, 0, 1, 2, 2, 1, 0, -1, -2, -2, -1, 0] as const;

const PLAYED = {
  en: [0, 0.25, 0.5, 1, 1.25, 1.5, 2, 2.25, 2.5],
  pt: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75],
} as const;

/** The wave that runs down the staff at the end and throws the letters off. */
const THROW = { at: 2.9, force: 150, x: 0.12 } as const;

const SPEED = 1.35;

/** How far the wave has pushed a point across the frame. */
function push({ beat, width }: Moment, x: number) {
  const age = beat - THROW.at;

  if (age < 0) {
    return 0;
  }

  const from = (x - THROW.x * width) / 1000 - age * SPEED;

  return (
    THROW.force * Math.exp(-age * 0.55) * Math.exp(-((from / 0.17) ** 2)) * Math.cos(from * 21)
  );
}

/** The letters are the notes: each sits at its pitch, and hops in cobalt when it's played. */
export const music = shot("music", 4, (now) => {
  const { beat, lang, pick, width } = now;
  const { gap, middles } = pick(STAFF.wide, STAFF.tall);
  const rows = block(now, say(now).music, { most: pick(400, 330), top: 0, width: pick(1700, 880) });
  const arrive = spring(beat + 0.3);
  const steps = Array.from({ length: 121 }, (_, step) => (step * width) / 120);

  const lines = middles.flatMap((middle, staff) =>
    [-2, -1, 0, 1, 2].map((line) => {
      const lead = staff === 0 && line === 0;
      const reach = lead ? width : width * Math.min(1, arrive * 1.1);

      const points = steps
        .filter((x) => x <= reach)
        .map((x) => `${x.toFixed(1)} ${(middle + line * gap + push(now, x)).toFixed(1)}`);

      return points.length > 1
        ? `<path d="M${points.join("L")}" fill="none" stroke="${lead ? COLORS.cobalt : COLORS.ink}" stroke-width="7"/>`
        : "";
    }),
  );

  let played = -1;

  const letters = rows.flatMap(({ size, text }, row) => {
    const word = set(text, size);
    const left = pick((width - word.width) / 2, 90);

    return word.letters
      .filter((letter) => letter.char !== " ")
      .map((letter) => {
        played += 1;
        const note = beat - (PLAYED[lang][played] ?? 0);
        const hop = note > 0 && note < 0.36 ? Math.sin((note / 0.36) * Math.PI) * gap * 0.55 : 0;
        const center = (middles[row] ?? 0) - ((TUNE[played] ?? 0) * gap) / 2 - hop;
        const middle = left + letter.x + letter.width / 2;
        // The wave throws each letter as it passes.
        const passed = (middle / width - THROW.x) / SPEED / 1.35 + 0.08;
        const age = Math.max(0, beat - THROW.at - passed);
        const side = played % 2 ? 1 : -1;
        const turn = age * age * 2.6 * side;
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        const lift = -age * (900 + (played % 3) * 260) + age * age * 5200;

        const path = bend(letter, (x, y): Point => {
          const [dx, dy] = [x - letter.x - letter.width / 2, y + size * X_MIDDLE];

          return [
            middle + dx * cos - dy * sin + age * side * 260,
            center + dx * sin + dy * cos + push(now, left + x) * 0.8 + lift,
          ];
        });

        return ink(path, note >= 0 && note < 0.3 ? "cobalt" : "ink");
      });
  });

  return { layers: [page(now, "cream", want(now) + lines.join("") + letters.join(""))] };
});
