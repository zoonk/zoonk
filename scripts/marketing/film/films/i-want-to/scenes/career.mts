/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import {
  along,
  box,
  disc,
  ink,
  into,
  mix,
  page,
  spring,
  words,
} from "../../../i-want-to/poster.mts";
import { type Color, bend, fit, set } from "../../../i-want-to/type.mts";
import { say, shot, want } from "./shot.mts";

/** How tall each letter of "invest" stands, in the letter's own heights, at the beats it moves on. */
const MARKET = [
  { at: -1, heights: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5] },
  { at: -0.05, heights: [0.7, 0.9, 1, 1.2, 1.35, 1.5, 1.6, 1.7] },
  { at: 0.5, heights: [0.55, 0.4, 0.3, 0.34, 0.25, 0.22, 0.24, 0.2] },
  { at: 0.9, heights: [0.7, 0.8, 0.7, 1.05, 1.2, 1.5, 1.7, 1.85] },
] as const;

export const invest = shot("invest", 2, (now) => {
  const { beat, height, pick, width } = now;
  const text = say(now).invest;
  const size = fit([text], pick(1720, 900));
  const word = set(text, size);
  const tall = pick(width / size / 3.4, 3.1);
  const base = pick(height - 90, 1380);
  const left = pick((width - word.width) / 2, 90);
  const last = word.letters.length - 1;
  const boom = into(along(beat, 1.2, 1.85));
  const flood = into(along(beat, 1.5, 1.98));

  const stand = (index: number) =>
    MARKET.reduce((now_, { at, heights }, move) => {
      const place = Math.round((index / last) * (heights.length - 1));
      const to = heights[place] ?? 1;
      return move === 0 ? to : mix(now_, to, spring(beat - at - index * 0.03, 8));
    }, 0);

  const letters = word.letters.map((letter, index) => {
    const up = stand(index) * tall * (index === last ? 1 + boom * 6 : 1);

    return ink(
      bend(letter, (x, y) => [left + x, base + y * up], 60),
      index === last ? "cobalt" : "ink",
    );
  });

  const stem = left + (word.letters[last]?.x ?? 0) + (word.letters[last]?.width ?? 0) * 0.45;

  return {
    layers: [
      page(
        now,
        "cream",
        want(now) +
          box({ height: 8, width, x: 0, y: base }, "ink") +
          letters.join("") +
          (flood > 0
            ? box(
                {
                  height,
                  width: mix(70, width * 2.2, flood),
                  x: stem - mix(35, width * 1.1, flood),
                  y: 0,
                },
                "cobalt",
              )
            : ""),
      ),
    ],
  };
});

/** A switch the size of the frame. */
export const career = shot("career", 2, (now) => {
  const { beat, height, pick, width } = now;
  const rows = say(now).career.split("\n");
  // A switch hits its end and stops there.
  const on = Math.min(1, spring(beat - 0.7, 8));
  const done = beat >= 0.85;

  const pill = pick(
    { height: 640, width: 1720, x: 100, y: 330 },
    { height: 1230, width: 780, x: 150, y: 460 },
  );

  const inset = 34;
  const radius = pick(pill.height, pill.width) / 2;
  const knob = radius - inset;
  // Off to on is left to right, or bottom to top on the vertical cut, which keeps the words up high.
  const away = pick(pill.width, pill.height) - radius * 2;
  const slid = pick({ x: away * on, y: 0 }, { x: 0, y: away * (1 - on) });
  const pop = 1 + 0.05 * (1 - spring(beat, 10));

  const label = (color: Color, start: { x: number; y: number }) => {
    const size = fit(rows, pick(870, 570), pick(270, 230));

    return rows
      .map((row, index) => {
        const across = pick(start.x, start.x - set(row, size).width / 2);
        return words(row, { color, size, x: across, y: start.y + index * size * 0.95 });
      })
      .join("");
  };

  const middle = pill.y + pill.height / 2;

  const off = pick(
    { x: pill.x + radius * 2 + 40, y: middle - 10 },
    { x: width / 2, y: pill.y + 245 },
  );

  const lit = pick(
    { x: pill.x + 130, y: middle - 10 },
    { x: width / 2, y: pill.y + pill.height - 270 },
  );

  const shine = done ? "cobalt" : "ink";

  return {
    layers: [
      page(
        now,
        done ? "cream" : "cobalt",
        `${want(
          now,
          done ? "ink" : "cream",
        )}<g transform="translate(${width / 2} ${height / 2}) scale(${pop}) translate(${-width / 2} ${-height / 2})">${box(
          { ...pill, radius },
          done ? "ink" : "cream",
        )}${label(done ? "cream" : "ink", done ? lit : off)}${disc(
          pill.x + radius + slid.x,
          pill.y + radius + slid.y,
          knob,
          shine,
        )}</g>`,
      ),
    ],
  };
});
