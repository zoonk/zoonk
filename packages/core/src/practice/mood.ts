import { type PracticeMarks } from "@zoonk/ai/tasks/practice/practice-marks";
import {
  PRACTICE_MOODS,
  type PracticeMoodName,
  type PracticeReason,
  type PracticeReveal,
  type PracticeTurn,
} from "@zoonk/ai/tasks/practice/practice-turn";
import { clamp } from "@zoonk/utils/clamp";

/** A line as the rules hear it: its marks, or nothing said at all. */
export type HeardLine = PracticeMarks | "silence";

export type PracticeStart = { isHard: boolean; starts: "annoyed" | "listening" };

type Goal = { brokenAt: number | null; metAt: number | null };

export type PracticeState = {
  goals: readonly Goal[];
  /** Null while they're still there. */
  leaves: "agreed" | "fedUp" | "outOfTime" | null;
  lines: number;
  /** A position in `PRACTICE_MOODS`, saved with each line. */
  mood: number;
  reveal: PracticeReveal;
  tally: Tally;
  turn: PracticeTurn;
};

type Tally = {
  apologies: number;
  asks: number;
  /** Doubts about a good offer still to answer before they say yes. */
  doubts: number;
  hasOffer: boolean;
  idle: number;
  isSore: boolean;
  justOffered: boolean;
  limitAsks: number;
  offers: number;
  pleas: number;
  promises: number;
  sinceBetter: number;
  untruths: number;
};

const GONE = PRACTICE_MOODS.indexOf("gone");
const LISTENING = PRACTICE_MOODS.indexOf("listening");
const WARM = PRACTICE_MOODS.indexOf("warm");

const GOAL_COUNT = 3;
/** Questions past these are fine, but only something new wins them over. */
const ASKS_THAT_HELP = 3;
const OFFERS_THAT_HELP = 2;
const LINES_IN_CIRCLES = 3;
const MAX_LINES = 20;
/** Fewer than these and nobody left: it doesn't count as practiced. */
const LINES_THAT_COUNT = 4;

function nameMood(mood: number): PracticeMoodName {
  return PRACTICE_MOODS[mood] ?? "gone";
}

export function startMood({ isHard, starts }: PracticeStart): PracticeState {
  const mood = PRACTICE_MOODS.indexOf(starts) - Number(isHard);

  return {
    goals: Array.from({ length: GOAL_COUNT }, () => ({ brokenAt: null, metAt: null })),
    leaves: null,
    lines: 0,
    mood,
    reveal: "none",
    tally: {
      apologies: 0,
      asks: 0,
      doubts: isHard ? 2 : 1,
      hasOffer: false,
      idle: 0,
      isSore: false,
      justOffered: false,
      limitAsks: 0,
      offers: 0,
      pleas: 0,
      promises: 0,
      sinceBetter: 0,
      untruths: 0,
    },
    turn: { mood: nameMood(mood), reason: "answers", reveal: "none" },
  };
}

function meetsNewGoal({ goals, marks }: { goals: readonly Goal[]; marks: PracticeMarks }) {
  return marks.goalsMet.some((index) => goals[index]?.metAt === null);
}

function hasSubstance(marks: PracticeMarks): boolean {
  return marks.asked || marks.offered || marks.promised || marks.goalsMet.length > 0;
}

/** What a line costs, and why. One cause is enough: three small faults in a line weigh like one. */
function findHarm({
  marks,
  tally,
}: {
  marks: PracticeMarks;
  tally: Tally;
}): { levels: number; reason: PracticeReason } | null {
  const substance = hasSubstance(marks);
  const isIdle = !substance && !marks.fits && !marks.apologized && !marks.pleaded;

  const causes: readonly (readonly [boolean, PracticeReason])[] = [
    [marks.untrue, "untrue"],
    [marks.repeated, "repeated"],
    [marks.blamed || marks.worse.length > 0, "excuse"],
    [marks.askedLimit && tally.limitAsks > 0, "limitAsked"],
    [marks.apologized && !substance && tally.apologies > 0 && !tally.isSore, "emptyApology"],
    [marks.pleaded && !substance && tally.pleas > 0, "pleading"],
    [isIdle && !tally.hasOffer && tally.idle > 0, "idle"],
  ];

  if (marks.rude) {
    return { levels: 2, reason: "rude" };
  }

  const cause = causes.find(([applies]) => applies);
  return cause ? { levels: 1, reason: cause[1] } : null;
}

function helps({
  goals,
  marks,
  tally,
}: {
  goals: readonly Goal[];
  marks: PracticeMarks;
  tally: Tally;
}): boolean {
  if (tally.isSore) {
    return marks.apologized;
  }

  return (
    (marks.asked && tally.asks < ASKS_THAT_HELP) ||
    (marks.offered && tally.offers < OFFERS_THAT_HELP) ||
    (marks.promised && tally.promises === 0) ||
    meetsNewGoal({ goals, marks })
  );
}

function count({
  better,
  marks,
  tally,
}: {
  better: boolean;
  marks: PracticeMarks;
  tally: Tally;
}): Tally {
  const substance = hasSubstance(marks);
  // A new offer stands in for the one before it, and a false one takes everything back.
  const hasOffer = !marks.untrue && (marks.fits || (tally.hasOffer && !marks.offered));

  return {
    apologies: tally.apologies + Number(marks.apologized && !substance),
    asks: tally.asks + Number(marks.asked),
    doubts: tally.doubts,
    hasOffer,
    idle: substance ? 0 : tally.idle + 1,
    isSore: marks.rude || (tally.isSore && !marks.apologized),
    justOffered: marks.offered,
    limitAsks: tally.limitAsks + Number(marks.askedLimit),
    offers: tally.offers + Number(marks.offered),
    pleas: tally.pleas + Number(marks.pleaded && !substance),
    promises: tally.promises + Number(marks.promised),
    sinceBetter: better ? 0 : tally.sinceBetter + 1,
    untruths: tally.untruths + Number(marks.untrue),
  };
}

function markGoals({
  goals,
  line,
  marks,
}: {
  goals: readonly Goal[];
  line: number;
  marks: PracticeMarks;
}): Goal[] {
  return goals.map((goal, index) => ({
    brokenAt: goal.brokenAt ?? (marks.goalsBroken.includes(index) ? line : null),
    metAt: goal.metAt ?? (marks.goalsMet.includes(index) ? line : null),
  }));
}

/** Asked while they listen, they say all of it. Asked while they're upset, only part. */
function openUp({
  asked,
  isHarmed,
  mood,
  reveal,
}: {
  asked: boolean;
  isHarmed: boolean;
  mood: number;
  reveal: PracticeReveal;
}): PracticeReveal {
  if (!asked || isHarmed || reveal === "all") {
    return reveal;
  }

  return mood >= LISTENING ? "all" : "part";
}

function explain({
  isHarmed,
  marks,
  tally,
}: {
  isHarmed: PracticeReason | null;
  marks: PracticeMarks;
  tally: Tally;
}): PracticeReason {
  if (isHarmed) {
    return isHarmed;
  }

  if (tally.isSore) {
    return "sore";
  }

  if (marks.askedLimit) {
    return "limitAsked";
  }

  if (marks.offered && !marks.fits) {
    return "unfit";
  }

  if (tally.hasOffer) {
    return "reluctant";
  }

  return marks.apologized && !hasSubstance(marks) ? "apology" : "answers";
}

function settle({
  next,
  reason,
}: {
  next: Omit<PracticeState, "leaves" | "turn">;
  reason: PracticeReason;
}): PracticeState {
  const turn = { mood: nameMood(next.mood), reveal: next.reveal };

  if (next.mood === GONE || next.tally.untruths > 1) {
    return {
      ...next,
      leaves: "fedUp",
      mood: GONE,
      turn: { ...turn, mood: "gone", reason: "hangsUp" },
    };
  }

  return next.lines >= MAX_LINES
    ? { ...next, leaves: "outOfTime", turn: { ...turn, reason: "outOfTime" } }
    : { ...next, leaves: null, turn: { ...turn, reason } };
}

/** After a price, silence is a fair move. Otherwise it's nobody on the line. */
function hearSilence(state: PracticeState): PracticeState {
  const { tally } = state;
  const isFair = tally.justOffered || tally.idle === 0;

  return settle({
    next: {
      ...state,
      lines: state.lines + 1,
      mood: clamp(state.mood - Number(!isFair), GONE, WARM),
      tally: {
        ...tally,
        idle: tally.justOffered ? tally.idle : tally.idle + 1,
        justOffered: false,
        sinceBetter: tally.sinceBetter + 1,
      },
    },
    reason: "silence",
  });
}

/**
 * How the other person takes one line. The same words always get the same reaction, whoever says
 * them, and no model decides a mood or an ending.
 */
export function moveMood({
  line,
  state,
}: {
  line: HeardLine;
  state: PracticeState;
}): PracticeState {
  if (state.leaves) {
    return state;
  }

  if (line === "silence") {
    return hearSilence(state);
  }

  const { goals, tally } = state;
  const harm = findHarm({ marks: line, tally });
  const isBetter = !harm && helps({ goals, marks: line, tally });
  const counted = count({ better: isBetter, marks: line, tally });

  const isInCircles =
    !harm && !isBetter && !counted.hasOffer && counted.sinceBetter >= LINES_IN_CIRCLES;

  const lost = harm?.levels ?? Number(isInCircles);
  const mood = clamp(state.mood - lost + Number(isBetter), GONE, WARM);
  const isWilling = !harm && counted.hasOffer && !counted.isSore && mood >= LISTENING;

  const next = {
    goals: markGoals({ goals, line: state.lines, marks: line }),
    lines: state.lines + 1,
    mood,
    reveal: openUp({ asked: line.asked, isHarmed: lost > 0, mood, reveal: state.reveal }),
    tally: { ...counted, doubts: counted.doubts - Number(isWilling && counted.doubts > 0) },
  };

  if (isWilling) {
    return counted.doubts > 0
      ? settle({ next, reason: "doubts" })
      : {
          ...next,
          leaves: "agreed",
          turn: { mood: nameMood(mood), reason: "agrees", reveal: next.reveal },
        };
  }

  return settle({
    next,
    reason: explain({
      isHarmed: harm?.reason ?? (isInCircles ? "circles" : null),
      marks: line,
      tally: counted,
    }),
  });
}

/**
 * Every state from the start to the last line, the starting one first. Going back into a moment, or
 * dropping a line somebody never said, plays the lines that are left.
 */
export function playMoods({
  lines,
  start,
}: {
  lines: readonly HeardLine[];
  start: PracticeStart;
}): PracticeState[] {
  return lines.reduce<PracticeState[]>(
    (states, line) => [...states, moveMood({ line, state: states.at(-1) ?? startMood(start) })],
    [startMood(start)],
  );
}

export function countsAsPracticed({ leaves, lines }: PracticeState): boolean {
  return leaves !== null || lines >= LINES_THAT_COUNT;
}

/**
 * The person's lines that could be the moment it turned, by position among their own, for a model
 * to pick from: where it got worse or something good was undone, or, when all went well, where it
 * got better.
 */
export function findTurningLines(states: readonly PracticeState[]): number[] {
  const moves = states.slice(1).map((state, index) => {
    const before = states[index]?.mood ?? state.mood;
    const isUndone = state.goals.some((goal) => goal.brokenAt === index);
    return { isDown: state.mood < before || isUndone, isUp: state.mood > before, line: index };
  });

  const down = moves.filter((move) => move.isDown);
  const up = moves.filter((move) => move.isUp);
  const turning = [down, up, moves].find((found) => found.length > 0) ?? [];

  return turning.map((move) => move.line);
}
