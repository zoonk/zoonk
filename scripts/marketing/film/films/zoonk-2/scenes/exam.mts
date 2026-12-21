/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import { ground, knock, photo, pose, screen, turn } from "../../../cutouts/paper.mts";
import { print } from "../../../cutouts/words.mts";
import { type Moment } from "../../../stage.mts";
import { ada } from "./lessons.mts";
import { after, say, shot, split } from "./scene.mts";

/** The lights go down for the answer, and up again when it's right. */
function room(now: Moment) {
  if (now.beat >= 8.5) {
    return ground(now, "yellow");
  }

  return now.beat >= 5.5 ? ground(now, "black") : turn(now, "blue", after(ada), "bottom");
}

export const exam = shot("exam", 12, (now) => {
  const { beat, pick } = now;
  const t = say(now);
  const right = beat >= 8.5;
  const struck = beat >= 4;
  const aside = beat < 4 ? 0 : pose(beat, 4, [0.1, 0.6, 1.08, 1]);

  const card = pick(
    { width: 960, x: 480 + aside * 390, y: 100 },
    { width: 860, x: 110, y: 500 + aside * 200 },
  );

  const row = now.lang === "en" ? 0.375 : 0.45;
  const target = { x: card.x + card.width * 0.72, y: card.y + card.width * row };
  const width = pick(620, 640);
  const slam = pose(beat, 3.6, [1, 0.9, 1.05, 1.1, 0.5, 0, 0.05, 0]);
  const back = beat >= 5 ? pose(beat, 5, [0, 0.3, 0.8, 1.5, 2.4]) : 0;
  const picked = struck ? "exam-1" : "exam-0";
  const state = right ? "exam-2" : picked;

  return {
    camera: knock(
      beat,
      [
        [0.2, 0.8],
        [4, 2.6],
        [8.5, 1.6],
      ],
      -0.7,
    ),
    layers: [
      ...room(now),
      ...screen(
        now,
        state,
        { ...card, id: "card", rotate: 2 },
        { at: 0.2, from: pick([1100, 0], [0, 1300]), loose: 0.6 },
      ),
      ...(beat >= 3.4 && back < 2.4
        ? photo(
            now,
            "gauntlet",
            {
              origin: "30% 85%",
              rotate: -18 + slam * 16,
              width,
              x: target.x - width * 0.3 + (slam + back) * 420,
              y: target.y - width * 1.1 - (slam + back) * 560,
            },
            { loose: 0.4 },
          )
        : []),
      ...print(now, t.exam, {
        color: right ? "black" : "white",
        fit: pick(740, 840),
        id: "line",
        on: [4],
        size: pick(340, 330),
        x: pick(74, 120),
        y: pick(120, 215),
      }),
      ...print(now, pick(split(t.examToo), t.examToo), {
        color: right ? "black" : "yellow",
        fit: pick(740, 840),
        id: "too",
        on: [6, 6.5, 7],
        size: pick(180, 146),
        x: pick(88, 120),
        y: pick(480, 530),
      }),
    ],
  };
});
