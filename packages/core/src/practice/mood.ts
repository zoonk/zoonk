import { type PracticeMarks } from "@zoonk/ai/tasks/practice/practice-marks";
import {
  PRACTICE_MOODS,
  type PracticeMoodName,
  type PracticeReason,
  type PracticeReveal,
  type PracticeTurn,
} from "@zoonk/ai/tasks/practice/practice-turn";
import { clamp } from "@zoonk/utils/clamp";
import {
  type PracticeGoal,
  type Tally,
  countLine,
  findHarm,
  hasSubstance,
  isHelpful,
  startTally,
} from "./_utils/weigh-line";

/** A line as the rules hear it: its marks, or nothing said at all. */
export type HeardLine = PracticeMarks | "silence";

export type PracticeStart = {
  isHard: boolean;
  needsAsking: boolean;
  starts: "annoyed" | "listening";
};

export type PracticeState = {
  goals: readonly PracticeGoal[];
  /** Null while they're still there. */
  leaves: "agreed" | "fedUp" | "outOfTime" | null;
  lines: number;
  /** A position in `PRACTICE_MOODS`, saved with each line. */
  mood: number;
  /** They won't say yes before somebody asked what's behind it. */
  needsAsking: boolean;
  reveal: PracticeReveal;
  tally: Tally;
  turn: PracticeTurn;
};

const GONE = PRACTICE_MOODS.indexOf("gone");
const LEAVING = PRACTICE_MOODS.indexOf("leaving");
const LISTENING = PRACTICE_MOODS.indexOf("listening");
const WARM = PRACTICE_MOODS.indexOf("warm");

const GOAL_COUNT = 3;
const LINES_IN_CIRCLES = 3;
const MAX_LINES = 14;
/** Fewer than these and nobody left: it doesn't count as practiced. */
const LINES_THAT_COUNT = 4;

function nameMood(mood: number): PracticeMoodName {
  return PRACTICE_MOODS[mood] ?? "gone";
}

export function startMood({ isHard, needsAsking, starts }: PracticeStart): PracticeState {
  const mood = PRACTICE_MOODS.indexOf(starts) - Number(isHard);

  return {
    goals: Array.from({ length: GOAL_COUNT }, () => ({ brokenAt: null, metAt: null })),
    leaves: null,
    lines: 0,
    mood,
    needsAsking,
    reveal: "none",
    tally: startTally(isHard),
    turn: { mood: nameMood(mood), reason: "answers", reveal: "none" },
  };
}

function markGoals({
  goals,
  line,
  marks,
}: {
  goals: readonly PracticeGoal[];
  line: number;
  marks: PracticeMarks;
}): PracticeGoal[] {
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

  if (marks.offered && !marks.fits && !tally.hasOffer) {
    return "unfit";
  }

  if (tally.hasOffer) {
    return hasSubstance(marks) ? "reluctant" : "doubts";
  }

  return marks.apologized && !hasSubstance(marks) ? "apology" : "answers";
}

function settle({
  misses = "none",
  next,
  reason,
}: {
  misses?: PracticeMarks["misses"];
  next: Omit<PracticeState, "leaves" | "turn">;
  reason: PracticeReason;
}): PracticeState {
  const turn = { misses, mood: nameMood(next.mood), reveal: next.reveal };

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

  return hearMarks({ line, state });
}

/** A good offer moves them, and once they doubt it only an answer does: "it's fine" isn't one. */
function isAnsweredFor({ counted, line }: { counted: Tally; line: PracticeMarks }): boolean {
  return counted.hasOffer && !counted.isSore && hasSubstance(line);
}

function hearMarks({ line, state }: { line: PracticeMarks; state: PracticeState }): PracticeState {
  const { goals, tally } = state;
  const harm = findHarm({ marks: line, tally });
  const isBetter = !harm && isHelpful({ goals, marks: line, tally });
  const counted = countLine({ better: isBetter, marks: line, tally });

  const isInCircles = !harm && !isBetter && counted.sinceBetter >= LINES_IN_CIRCLES;

  const lost = harm?.levels ?? Number(isInCircles);
  // Nobody leaves on the first thing they hear, however bad.
  const lowest = state.lines === 0 ? LEAVING : GONE;
  const mood = clamp(state.mood - lost + Number(isBetter), lowest, WARM);
  const isMoved = !harm && mood >= LISTENING && isAnsweredFor({ counted, line });

  const reveal = openUp({ asked: line.asked, isHarmed: lost > 0, mood, reveal: state.reveal });

  // Whoever recites everything they can offer hasn't found out what helps.
  const isUnasked = state.needsAsking && reveal === "none";
  const isWilling = isMoved && !isUnasked;

  const next = {
    goals: markGoals({ goals, line: state.lines, marks: line }),
    lines: state.lines + 1,
    mood,
    needsAsking: state.needsAsking,
    reveal,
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

  if (isMoved && !isInCircles) {
    return settle({
      next: { ...next, tally: { ...next.tally, isHolding: true } },
      reason: "holdsBack",
    });
  }

  return settle({
    misses: line.misses,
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
  const states = [startMood(start)];

  for (const line of lines) {
    states.push(moveMood({ line, state: states.at(-1) ?? startMood(start) }));
  }

  return states;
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
