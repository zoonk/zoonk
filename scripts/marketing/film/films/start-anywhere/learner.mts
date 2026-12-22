/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** The learner on the map: one red dot, and the window it opens. */
import { type Moment } from "../../stage.mts";
import { type View, clamp, mix, project, ramp } from "../../start-anywhere/camera.mts";
import { type Lens, type Spot, travel } from "../../start-anywhere/lens.mts";
import { BEATS } from "./beats.mts";
import { CARD, HOMES, ORDER, PRESS, WINDOW, cutOf } from "./frame.mts";
import { LESSONS, type Lesson, opened } from "./lessons.mts";
import { STARS } from "./map.mts";
import { CARETS, STORY } from "./words.mts";

const button = (now: Moment) => {
  const { top, width, x, y } = CARD[cutOf(now)];
  const size = width / 360;
  return { x: x + 262 * size, y: y + (431 + 22 - top) * size };
};

export const GOAL = { tall: { width: 840, y: 640 }, wide: { width: 1080, y: 430 } } as const;

export const typed = ({ beat, lang }: Moment) =>
  Math.round(clamp((beat - BEATS.goal - 0.6) / 2.4) * STORY[lang].goal.length);

/** Just after the last letter typed: the learner's dot is the cursor. */
function caretOf(now: Moment): Spot {
  const { width, y } = GOAL[cutOf(now)];
  const size = width / 328;
  const at = CARETS[now.lang][typed(now)] ?? 0;
  return { x: (now.width - width) / 2 + (at + 11) * size, y: y + 34.5 * size };
}

/** Between two lessons the dot leaps from the star it leaves to the one that lights up. */
function hop({ beat }: Moment, view: View): Spot {
  const [from, to] =
    beat < BEATS.talk.close ? (["scale", "talk"] as const) : (["talk", "exam"] as const);

  const gone = ramp(beat, LESSONS[from].close + 0.75, BEATS[to].lit);
  const start = project(view, HOMES[from].x, HOMES[from].y);
  const end = project(view, HOMES[to].x, HOMES[to].y);

  return {
    x: mix(start.x, end.x, gone),
    y: mix(start.y, end.y, gone) - Math.sin(gone * Math.PI) * 130,
  };
}

/** The learner's dot: at home on the map, out to press what the app shows, and inside each lesson. */
export function you(now: Moment, view: View, lens: Lens, open: Lesson | undefined): Spot {
  const { beat, lang, pick } = now;
  const home = project(view, 0, 0);

  if (open) {
    const size = pick(...open.size);
    const rest = { x: 0, y: 0 };

    const at = travel(beat, [
      { at: open.open, ...rest },
      { at: open.open + 1.3, x: open.rest.x * size, y: open.rest.y * size },
      ...open
        .touches(lang)
        .map((touch) => ({ at: touch.at, x: touch.x * size, y: touch.y * size })),
      { at: open.close + 0.5, ...rest },
    ]);

    return { x: lens.x + at.x * lens.scale, y: lens.y + at.y * lens.scale };
  }

  if (beat >= BEATS.exam.close || beat < BEATS.goal) {
    return home;
  }

  if (beat > BEATS.scale.close) {
    return hop(now, view);
  }

  const press = PRESS[cutOf(now)];
  const caret = caretOf(now);

  if (beat < BEATS.build - 0.7) {
    const gone = ramp(beat, BEATS.goal, BEATS.goal + 0.85);
    return { x: mix(home.x, caret.x, gone), y: mix(home.y, caret.y, gone) };
  }

  if (beat < BEATS.path) {
    const from = beat < BEATS.build + 0.2 ? caret : home;
    const out = ramp(beat, BEATS.build - 0.7, BEATS.build);
    const gone = out * (1 - ramp(beat, BEATS.build + 0.3, BEATS.path));
    const spot = { x: press.x + pick(200, 230), y: press.y };
    return { x: mix(from.x, spot.x, gone), y: mix(from.y, spot.y, gone) };
  }

  const start = button(now);
  const out = ramp(beat, BEATS.start - 1.1, BEATS.start);
  const back = ramp(beat, BEATS.start + 0.25, BEATS.start + 1.2);
  const gone = out * (1 - back);
  return { x: mix(home.x, start.x, gone), y: mix(home.y, start.y, gone) };
}

export function lensAt(now: Moment, view: View) {
  const { beat } = now;
  const cut = cutOf(now);
  const name = ORDER.find((key) => beat >= LESSONS[key].open && beat < LESSONS[key].close + 0.9);
  const lesson = name && LESSONS[name];
  const home = name ? HOMES[name] : STARS.first;
  const spot = project(view, home.x, home.y);

  const lens: Lens = {
    ...(lesson ? { x: spot.x, y: spot.y } : { x: WINDOW[cut].x, y: WINDOW[cut].y }),
    eye: WINDOW[cut].eye,
    from: WINDOW[cut].from,
    open: lesson ? opened(lesson, beat) : 0,
    radius: WINDOW[cut].radius,
    scale: lesson ? mix(1, view.zoom, clamp((view.zoom - 0.9) * 10)) : 1,
  };

  return { lens, lesson, name };
}
