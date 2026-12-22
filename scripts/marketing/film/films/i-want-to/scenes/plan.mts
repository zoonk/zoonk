/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import { along, both, into, mix, page, spring, words } from "../../../i-want-to/poster.mts";
import { fit, set } from "../../../i-want-to/type.mts";
import { card, pointer, tap } from "./piece.mts";
import { say, shot } from "./shot.mts";

/** Where each lesson's row starts in the captured plan, as a part of its height. */
const ROWS = [0.455, 0.65, 0.755, 0.86, 1] as const;

/** The verdict's height in the capture, as a part of its width. */
const VERDICT = 0.3;
const VERDICT_COLOR = "#e4effb";

export const plan = shot("plan", 8, (now) => {
  const { beat, height, pick, width } = now;
  const text = say(now).plan;
  const rows = text.split("\n");
  const size = fit(rows, pick(740, 900), pick(230, 300));
  const one = fit([rows.join(" ")], 920);
  const wide = pick(980, 960);
  // The top of the capture is only its picture of a path, and the lessons matter more.
  const crop = 0.212;
  const tall = (wide * 1724) / 1440;
  // The vertical cut has room for one thing at a time: the words, then the plan, whose rows land on the same beats.
  const wait = pick(0, 0.5);
  const land = spring(beat - wait, 8);
  const shrink = pick(0, both(along(beat, 0.35, 0.8)));
  const open = into(along(beat, 7.35, 8));

  const at = pick({ x: 880, y: (height - tall * (1 + crop)) / 2 }, { x: 60, y: 405 - tall * crop });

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
            const up = spring(beat - 0.12 - index * pick(0.25, 0.1), 7);
            const y = pick(height / 2 - (rows.length / 2 - 0.85) * size, 800) + index * size * 0.98;
            const before = index === 0 ? 0 : set(`${rows[0] ?? ""} `, one).width - one * 0.045;

            return `<g transform="translate(${(1 - up) * -500} 0)">${words(line, {
              color: "cream",
              size: mix(size, one, shrink),
              x: mix(pick(95, 90), 80 + before, shrink),
              y: mix(y, 350, shrink),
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

/** The question, as large as the frame takes it: this is what learning here looks like. */
export const answer = shot("answer", 12, (now) => {
  const { beat, height, lang, pick, width } = now;
  const rows = say(now).start.split("\n");
  const size = fit(rows, pick(1500, 900), pick(400, 400));
  const wide = pick(1320, 960);
  const land = spring(beat - 1.4, 8);
  const tall = wide * (lang === "en" ? 0.68 : 0.755);
  const at = { x: (width - wide) / 2, y: pick((height - tall) / 2, 270) };
  const waiting = beat >= 6.4 ? "question-1" : "question-0";
  const right = beat >= 7.1;
  const row = at.y + wide * (lang === "en" ? 0.238 : 0.313);
  const hop = both(along(beat, 5.5, 6.25));
  const done = spring(beat - 7.25, 8);
  // The verdict comes up over the other answers on the wide cut, as it does in the app, and hides them.
  const under = wide * VERDICT;
  const below = pick(row + wide * 0.09, at.y + tall + 22);
  const deep = pick(height - 40 - below, under);
  const pop = right ? 1 + 0.03 * (1 - spring(beat - 7.1, 11)) : 1;
  const fall = into(along(beat, 11.35, 12)) * width;

  return {
    camera: { scale: 1 + Math.max(0, beat - 1.4) * 0.003 },
    layers: [
      page(
        now,
        "ink",
        rows
          .map((line, index) => {
            const up = spring(beat - 0.05 - index * 0.25, 7);
            const y = pick(470, 820) + index * size * 0.98 - land * height;

            return `<g transform="translate(${(1 - up) * -700} 0)">${words(line, {
              color: "cream",
              size,
              x: pick(100, 90),
              y,
            })}</g>`;
          })
          .join(""),
      ),
      {
        ...card("question", {
          image: now.asset(right ? "question-2" : waiting),
          radius: 48,
          width: wide,
          x: at.x + fall,
          y: at.y + (1 - land) * height,
        }),
        scale: pop,
      },
      ...(beat >= 7.25
        ? [
            {
              html: `<div style="display:flex;align-items:center;height:${deep}px;border-radius:48px;overflow:hidden;background:${VERDICT_COLOR}"><img src="${now.asset("verdict")}"></div>`,
              id: "verdict",
              width: wide,
              x: at.x + fall,
              y: below + (1 - done) * (height - below),
            },
          ]
        : []),
      ...(beat >= 5.5 && beat < 7.6
        ? [
            {
              ...pointer({
                height: 104,
                press: 1,
                width: 14,
                x: mix(-60, at.x + wide * 0.76, hop),
                y: mix(row + 500, row, hop),
              }),
              scale: tap(beat, 6.4),
            },
          ]
        : []),
    ],
  };
});
