// The pieces worth showing, per screen: a scene picks one in focus and one behind it. Each is found by
// the app's own data-slot, at the narrowest width that gives its composed layout on a wide screen
// (`wide`), or at a phone's width for the 4:5 frame.
import { LEARNERS, type LearnerId } from "../learners/learners";
import { type PieceSpec } from "./kit";

const CHROME = ['[data-slot="page-top-bar"]', '[data-slot="bottom-bar"]'];
const TAB_CHROME = [...CHROME, '[data-slot="learn-bottom-navigation"]'];
const HEADING = '[data-slot="onboarding-heading"]';
const PHONE = 430;
/** Room under a piece whose rows arrive with a short rise, so its crop never cuts the last one on the way. */
const RISE: [number, number, number, number] = [0, 0, 18, 0];
// ListGroup replaces the slot its callers give it (`today-status`, `reveal-path`) with its own, so
// these lists are found by what they hold.
/** Today's missions and week rows. */
export const STATUS_ROWS = '[data-slot="list-group"]:has([data-slot="week-rings"])';
/** The reveal's path beside the first set: a phase or subject per row. */
const REVEAL_PATH =
  '[data-slot="page-aside"] [data-slot="list-group"]:has([data-slot="collapsible"])';

type Screen = "goal" | "reveal" | "today";

export type PieceOptions = {
  /** The app's wide layout; the phone's otherwise. */
  wide: boolean;
  /** A width other than the piece's own. */
  w?: number;
  /** More of the view's parameters, such as "typed=0". */
  query?: string;
};

function base(screen: Screen, who: LearnerId, { query, w, wide }: PieceOptions, wideWidth: number) {
  const view = [
    `views=learners&view=learner-${screen}`,
    `learner=${who}`,
    `lang=${LEARNERS[who].lang}`,
    query,
  ]
    .filter(Boolean)
    .join("&");
  return { view, w: w ?? (wide ? wideWidth : PHONE) };
}

type PieceFor = (who: LearnerId, options: PieceOptions) => PieceSpec;

export const pieces = {
  goal: {
    /** "What's your goal?" and the line under it. */
    heading: (who, o) => ({
      ...base("goal", who, o, 660),
      crop: [HEADING],
      hide: CHROME,
      radius: 0,
    }),
    /** The box with the learner's sentence; one line from 660 px. */
    box: (who, o) => ({
      ...base("goal", who, o, 660),
      crop: ['[data-slot="goal-field"]'],
      hide: CHROME,
      lift: true,
    }),
    /** "Build my plan", where the wide layout's bottom bar puts it. */
    button: (who, o) => ({
      ...base("goal", who, o, 1240),
      h: 700,
      crop: ['[data-slot="bottom-bar-actions"] button[type="submit"]'],
      css: '[data-slot="page-top-bar"] { visibility: hidden !important; }',
    }),
  },
  reveal: {
    /** "Your plan is ready" and the goal's name. */
    heading: (who, o) => ({
      ...base("reveal", who, o, 660),
      crop: [HEADING],
      pad: RISE,
      hide: CHROME,
      radius: 0,
    }),
    /** The plan's first screen: its line of stops, "Your plan is ready" and the set's lessons, the first one large. */
    set: (who, o) => ({
      ...base("reveal", who, o, 660),
      crop: ['[data-slot="stops-line"]', '[data-slot="first-set"]'],
      pad: RISE,
      hide: CHROME,
      radius: 0,
    }),
    /**
     * The rest of the plan: a language goal's phases with their chapters, or an exam's subjects with
     * their topics, as the wide layout lists them beside the first set (from 72rem, 1152 px).
     */
    structure: (who, o) => ({
      ...base("reveal", who, { ...o, w: undefined, wide: true }, 1240),
      crop: [REVEAL_PATH],
      pad: RISE,
      hide: CHROME,
      radius: 0,
    }),
  },
  today: {
    /** "Today" and the open set: its name, its meter, its lessons and the next set's row. */
    day: (who, o) => ({
      ...base("today", who, o, PHONE),
      crop: ['[data-slot="page-header"]', '[data-slot="today-set"]'],
      pad: [10, 12, RISE[2], 12],
      hide: TAB_CHROME,
      radius: 0,
    }),
    /** The missions and the week's rings. */
    week: (who, o) => ({
      ...base("today", who, o, PHONE),
      crop: [STATUS_ROWS],
      pad: RISE,
      hide: TAB_CHROME,
      radius: 0,
    }),
  },
} satisfies Record<Screen, Record<string, PieceFor>>;
