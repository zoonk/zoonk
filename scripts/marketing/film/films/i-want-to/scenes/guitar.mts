/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import {
  along,
  both,
  box,
  clamp,
  ink,
  into,
  mix,
  page,
  spring,
  words,
} from "../../../i-want-to/poster.mts";
import { COLORS, type Point, bend, fit, set } from "../../../i-want-to/type.mts";
import { type Moment } from "../../../stage.mts";
import { corner, cursor, lines, opening, say, shot, want } from "./shot.mts";

const GUITAR = { tall: { gap: 205, strings: 560 }, wide: { gap: 86, strings: 400 } };

/** The cursor lies down and becomes a string while the words go to their corner. */
export const start = shot("start", 4, (now) => {
  const { beat, width } = now;
  const { rows, size, x, y } = opening(now);
  const to = corner(now);
  const part = both(along(beat, 3, 3.75));
  const last = rows.at(-1) ?? "";
  const caret = cursor(last, size, x, y + (rows.length - 1) * size * 0.95);
  const { gap, strings } = now.pick(GUITAR.wide, GUITAR.tall);
  const lie = both(along(beat, 3.05, 3.85));
  const lit = beat % 1 < 0.55 || beat >= 3;
  const ask = now.pick([say(now).ask], say(now).askTall.split("\n"));
  const small = fit(ask, now.pick(1100, 700), now.pick(100, 100));
  const gone = into(along(beat, 2.9, 3.35)) * -700;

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
                  y: mix(caret.y, strings + gap * 2, lie),
                },
                "cobalt",
              )
            : ""),
      ),
    ],
  };
});

/** When each pluck comes, where on the string, and how hard. */
const PLUCKS = [
  { at: 0, force: 70, x: 0.34 },
  { at: 1, force: 80, x: 0.7 },
  { at: 1.9, force: 150, x: 0.12 },
] as const;

const SPEED = 1.35;

/** How far a pluck has pushed a point across the frame: two waves running apart, dying out. */
function push(now: Moment, x: number) {
  const { beat, width } = now;

  return PLUCKS.reduce((sum, pluck) => {
    const age = beat - pluck.at;

    if (age < 0) {
      return sum;
    }

    const wave = [-1, 1].reduce((total, way) => {
      const from = (x - pluck.x * width) / 1000 - way * age * SPEED;
      return total + Math.exp(-((from / 0.17) ** 2)) * Math.cos(from * 21);
    }, 0);

    const ring = Math.sin((Math.PI * x) / width) * Math.sin(age * 40) * 0.12 * Math.exp(-age * 2);
    return sum + pluck.force * Math.exp(-age * 0.55) * (wave * 0.75 + ring);
  }, 0);
}

export const guitar = shot("guitar", 3, (now) => {
  const { beat, pick, width } = now;
  const { gap, strings } = pick(GUITAR.wide, GUITAR.tall);
  const rows = lines(now, say(now).guitar);
  const size = fit(rows, pick(1740, 900), pick(420, 390));
  const base = pick(strings + gap * 4.45, strings + gap * 1.95);
  const by = pick(1, 1.4);
  const arrive = spring(beat + 0.25);
  const thrown = PLUCKS[2];

  const string = (index: number) => {
    const y = strings + index * gap;
    const share = index === 2 ? 1 : 0.72 - Math.abs(index - 2) * 0.09;
    const steps = Array.from({ length: 121 }, (_, step) => (step * width) / 120);
    const reach = index === 2 ? width : width * clamp(arrive * 1.1);

    return `<path d="M${steps
      .filter((x) => x <= reach)
      .map((x) => `${x.toFixed(1)} ${(y + push(now, x) * share).toFixed(1)}`)
      .join(
        "L",
      )}" fill="none" stroke="${index === 2 ? COLORS.cobalt : COLORS.ink}" stroke-width="${3 + index * 1.1}"/>`;
  };

  const letters = rows.flatMap((row, index) => {
    const word = set(row, size);
    const y = base + index * gap * 2.35;
    const left = pick((width - word.width) / 2, 90);

    return word.letters.map((letter, at) => {
      const middle = left + letter.x + letter.width / 2;
      // The last wave throws each letter as it passes.
      const age = Math.max(0, beat - thrown.at - (middle / width - thrown.x) / SPEED / 1.35 - 0.08);
      const side = at % 2 ? 1 : -1;
      const turn = age * age * 2.6 * side;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const lift = -age * (900 + (at % 3) * 260) + age * age * 5200;

      return bend(letter, (x, py): Point => {
        const wave = push(now, left + x) * 0.8;
        const [dx, dy] = [x - letter.x - letter.width / 2, py * by + size * 0.25];

        return [
          middle + dx * cos - dy * sin + age * side * 260,
          y - size * 0.25 + dx * sin + dy * cos + wave + lift,
        ];
      });
    });
  });

  const all = Array.from({ length: 6 }, (_, index) => string(index));

  return {
    layers: [
      page(
        now,
        "cream",
        want(now) +
          all.filter((_, index) => index !== 2).join("") +
          ink(letters.join("")) +
          (all[2] ?? ""),
      ),
    ],
  };
});
