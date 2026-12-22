/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import { along, both, into, mix, page, spring, words } from "../../../i-want-to/poster.mts";
import { fit } from "../../../i-want-to/type.mts";
import { card, pointer, tap } from "./piece.mts";
import { say, shot } from "./shot.mts";

/** Where each lesson's row starts in the captured plan, as a part of its height. */
const ROWS = [0.455, 0.65, 0.755, 0.86, 1] as const;

export const plan = shot("plan", 8, (now) => {
  const { beat, height, pick, width } = now;
  const text = say(now).plan;
  const rows = text.split("\n");
  const size = fit(rows, pick(740, 900), pick(230, 190));
  const wide = pick(980, 860);
  // The top of the capture is only its picture of a path, and the lessons matter more.
  const crop = 0.212;
  const tall = (wide * 1724) / 1440;
  const land = spring(beat, 8);
  const open = into(along(beat, 7.35, 8));

  const at = pick(
    { x: 880, y: (height - tall * (1 + crop)) / 2 },
    { x: 110, y: 605 - tall * crop },
  );

  const seen = beat < 1 ? 0 : Math.min(4, Math.floor((beat - 1) * 2) + 1);
  const from = ROWS[seen] ?? 1;
  const hop = both(along(beat, 5.6, 6.4));
  const row = at.y + tall * 0.568;

  const cover = `<div style="position:absolute;inset:${from * 100}% 0 0 0;background:#fff"></div>`;

  return {
    camera: {
      scale: 1 + beat * 0.006 + open * 1.4,
      x: -(at.x + wide / 2 - width / 2) * open * 2.2,
      y: -(row - height / 2) * open * 2.2,
    },
    layers: [
      page(
        now,
        "cobalt",
        rows
          .map((line, index) => {
            const up = spring(beat - 0.12 - index * 0.25, 7);
            const y = pick(height / 2 - (rows.length / 2 - 0.85) * size, 325) + index * size * 0.98;

            return `<g transform="translate(${(1 - up) * -500} 0)">${words(line, {
              color: "cream",
              size,
              x: pick(95, 90),
              y,
            })}</g>`;
          })
          .join(""),
      ),
      {
        ...card("plan", {
          image: now.asset("plan"),
          over: cover,
          radius: 34,
          width: wide,
          x: at.x,
          y: at.y + (1 - land) * height * 0.9,
        }),
        clip: `inset(${crop * 100}% 0 0 0 round 34px)`,
        rotate: (1 - land) * 9,
      },
      ...(beat >= 5.6
        ? [
            {
              ...pointer({
                height: 96,
                press: 1,
                width: 13,
                x: mix(width + 60, at.x + wide * 0.9, hop),
                y: mix(row - 300, row + 6, hop),
              }),
              scale: tap(beat, 6.75),
            },
          ]
        : []),
    ],
  };
});

export const answer = shot("answer", 11, (now) => {
  const { beat, height, pick, width } = now;
  const text = say(now).start;
  const rows = text.split("\n");
  const size = fit(rows, pick(740, 900), pick(220, 220));
  const wide = 880;
  const land = spring(beat + 0.12, 8);
  const at = pick({ x: 940, y: now.lang === "en" ? 95 : 65 }, { x: 100, y: 610 });
  const picked = beat >= 5;
  const right = beat >= 5.75;
  const waiting = picked ? "question-1" : "question-0";
  const image = now.asset(right ? "question-2" : waiting);
  const row = at.y + wide * (now.lang === "en" ? 0.238 : 0.313);
  const hop = both(along(beat, 4.1, 4.85));
  const done = spring(beat - 5.9, 8);
  // The question's own height in the capture, which the app's verdict goes under.
  const below = at.y + wide * (now.lang === "en" ? 0.68 : 0.755) + 22;
  const pop = right ? 1 + 0.045 * (1 - spring(beat - 5.75, 11)) : 1;
  const fall = into(along(beat, 10.35, 11));

  return {
    camera: { scale: 1 + beat * 0.005 },
    layers: [
      page(
        now,
        "ink",
        rows
          .map((line, index) => {
            const up = spring(beat - 0.1 - index * 0.25, 7);
            const y = pick(height / 2 - (rows.length / 2 - 0.85) * size, 330) + index * size * 0.98;

            return `<g transform="translate(${(1 - up) * -500 - fall * 1100} 0)">${words(line, {
              color: "cream",
              size,
              x: pick(95, 90),
              y,
            })}</g>`;
          })
          .join(""),
      ),
      {
        ...card("question", {
          image,
          radius: 40,
          width: wide,
          x: at.x + fall * width,
          y: at.y + (1 - land) * 300,
        }),
        scale: pop * mix(1.25, 1, Math.min(1, land)),
      },
      ...(beat >= 5.9
        ? [
            card("verdict", {
              image: now.asset("verdict"),
              opacity: Math.min(1, done * 2),
              radius: 40,
              width: wide,
              x: at.x + fall * width,
              y: below + (1 - done) * 90,
            }),
          ]
        : []),
      ...(beat >= 4.1 && beat < 6.1
        ? [
            {
              ...pointer({
                height: 104,
                press: 1,
                width: 14,
                x: mix(-60, at.x + wide * 0.76, hop) + fall * width,
                y: mix(row + 500, row, hop),
              }),
              scale: tap(beat, 5),
            },
          ]
        : []),
    ],
  };
});
