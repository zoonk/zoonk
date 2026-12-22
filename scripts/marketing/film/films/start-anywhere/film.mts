/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** "Start anywhere": one camera move from a question to a sky of everything you could learn, and back into a lesson. */
import { type Film, type Lang, type Moment, type Picture, type Shot } from "../../stage.mts";
import { look, ramp } from "../../start-anywhere/camera.mts";
import { dot, drawing, rim } from "../../start-anywhere/lens.mts";
import { INK } from "../../start-anywhere/sky.mts";
import { atlas } from "./atlas.mts";
import { BEATS } from "./beats.mts";
import { captions, ending, goal, lines, mark, plan } from "./cards.mts";
import { cover } from "./cover.mts";
import { camera } from "./flight.mts";
import { STOP, cutOf } from "./frame.mts";
import { lensAt, you } from "./learner.mts";

/** How long the shutter stays open, in beats. */
const SHUTTER = 0.055;

const presses = (lang: Lang) => [
  BEATS.build,
  BEATS.start,
  ...BEATS.scale.taps,
  BEATS.scale.split,
  ...BEATS.talk.taps[lang],
  BEATS.exam.slide[0],
  BEATS.end,
  BEATS.end + 2,
  BEATS.end + 4,
];

/** The last note's rings, crossing the paper from the full stop. */
function echoes(now: Moment) {
  const { beat, height, lang, width } = now;
  const { x, y } = STOP[cutOf(now)][lang];

  return [0, 2, 4, 6]
    .map((at) => (beat - BEATS.end - at) / 5)
    .filter((part) => part > 0 && part < 1)
    .map(
      (part) =>
        `<circle cx="${x}" cy="${y}" r="${part * Math.hypot(width, height)}" fill="none" stroke="${INK}" stroke-width="2.5" opacity="${0.3 * (1 - part)}"/>`,
    )
    .join("");
}

/** The dot, and the ring its last press left where it pressed. */
function touch(now: Moment, size: number) {
  const at = (beat: number) => {
    const then = { ...now, beat };
    const view = look(then, camera(then), beat);
    const { lens, lesson } = lensAt(then, view);
    return you(then, view, lens, lesson);
  };

  const last = presses(now.lang)
    .toSorted((one, other) => one - other)
    .findLast((press) => press <= now.beat);

  return dot(
    at(now.beat),
    size,
    last === undefined ? undefined : { since: now.beat - last, spot: at(last) },
  );
}

function draw(now: Moment): Picture {
  const { beat, pick } = now;
  const keys = camera(now);
  const view = look(now, keys, beat);
  const { lens, lesson } = lensAt(now, view);
  const finished = beat >= BEATS.end - 0.6;
  // While the whole sky falls into it, the sky is the dot.
  const hidden = beat > BEATS.exam.close + 0.9 && !finished;
  const pulse = 1 + 0.1 * Math.sin((beat / 2) * Math.PI) * Number(beat < BEATS.out);
  const size = (lesson ? pick(30, 30) : pick(17, 19)) * pulse;

  const learner = [
    lesson ? rim(now, lens, ramp(beat, lesson.right, lesson.right + 0.9)) : "",
    hidden ? "" : touch(now, size),
    finished ? mark(now) : "",
    finished ? echoes(now) : "",
  ];

  return {
    layers: [
      drawing(now, "map", atlas(now, { before: look(now, keys, beat - SHUTTER), lens, view })),
      ...lines(now, view),
      ...goal(now),
      ...plan(now),
      ...(lens.open > 0 ? (lesson?.layers(now, lens) ?? []) : []),
      ...captions(now),
      ...ending(now),
      drawing(now, "you", learner.join("")),
    ],
  };
}

/** Named stretches of the one move, so a cue or a draft can start from any of them. */
const stretches = [
  ["question", 0],
  ["out", 3],
  ["sky", BEATS.sky],
  ["goal", BEATS.goal],
  ["path", BEATS.path],
  ["plan", 29],
  ["dive", 35],
  ["scale", 37],
  ["talk", 45],
  ["exam", 57],
  ["back", 66],
  ["end", BEATS.end],
] as const;

const shots: Shot[] = stretches.map(([name, start], index) => ({
  beats: (stretches[index + 1]?.[1] ?? BEATS.total) - start,
  draw: (now) => draw({ ...now, beat: start + now.beat }),
  name,
}));

/** @lintignore The renderer imports the film it's asked for. */
export const film: Film = { bpm: 120, fps: 60, shots, stills: [cover] };
