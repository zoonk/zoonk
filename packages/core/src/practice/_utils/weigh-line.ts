import { type PracticeMarks } from "@zoonk/ai/tasks/practice/practice-marks";
import { type PracticeReason } from "@zoonk/ai/tasks/practice/practice-turn";

export type PracticeGoal = { brokenAt: number | null; metAt: number | null };

export type Tally = {
  answers: number;
  apologies: number;
  asks: number;
  /** Doubts about a good offer still to answer before they say yes. */
  doubts: number;
  hasOffer: boolean;
  idle: number;
  /** They said it depends, and nobody asked on what. */
  isHolding: boolean;
  isSore: boolean;
  justOffered: boolean;
  limitAsks: number;
  offers: number;
  pleas: number;
  promises: number;
  sinceBetter: number;
  untruths: number;
};

/** Questions past these are fine, but only something new wins them over. */
const ANSWERS_THAT_HELP = 3;
const ASKS_THAT_HELP = 3;
const OFFERS_THAT_HELP = 2;

export function startTally(isHard: boolean): Tally {
  return {
    answers: 0,
    apologies: 0,
    asks: 0,
    doubts: isHard ? 2 : 1,
    hasOffer: false,
    idle: 0,
    isHolding: false,
    isSore: false,
    justOffered: false,
    limitAsks: 0,
    offers: 0,
    pleas: 0,
    promises: 0,
    sinceBetter: 0,
    untruths: 0,
  };
}

function meetsNewGoal({ goals, marks }: { goals: readonly PracticeGoal[]; marks: PracticeMarks }) {
  return marks.goalsMet.some((index) => goals[index]?.metAt === null);
}

export function hasSubstance(marks: PracticeMarks): boolean {
  return (
    marks.answered || marks.asked || marks.offered || marks.promised || marks.goalsMet.length > 0
  );
}

/** What a line costs, and why. One cause is enough: three small faults in a line weigh like one. */
export function findHarm({
  marks,
  tally,
}: {
  marks: PracticeMarks;
  tally: Tally;
}): { levels: number; reason: PracticeReason } | null {
  const substance = hasSubstance(marks);
  const isIdle = !substance && !marks.apologized && !marks.pleaded;

  const causes: readonly (readonly [boolean, PracticeReason])[] = [
    [marks.untrue, "untrue"],
    // Saying a day again is no fault when that's what they just doubted, and neither is a second sorry
    // in a line that asks something new.
    [marks.repeated && !marks.answered && !marks.asked, "repeated"],
    [marks.blamed || marks.worse.length > 0, "excuse"],
    [marks.askedLimit && tally.limitAsks > 0, "limitAsked"],
    [marks.apologized && !substance && tally.apologies > 0 && !tally.isSore, "emptyApology"],
    [marks.pleaded && !substance && tally.pleas > 0, "pleading"],
    [isIdle && tally.idle > 0, "idle"],
    // Offering more, or the same, isn't asking.
    [tally.isHolding && !marks.asked, "holdsBack"],
  ];

  if (marks.rude) {
    return { levels: 2, reason: "rude" };
  }

  const cause = causes.find(([applies]) => applies);
  return cause ? { levels: 1, reason: cause[1] } : null;
}

export function isHelpful({
  goals,
  marks,
  tally,
}: {
  goals: readonly PracticeGoal[];
  marks: PracticeMarks;
  tally: Tally;
}): boolean {
  if (tally.isSore) {
    return marks.apologized;
  }

  return (
    (marks.answered && tally.answers < ANSWERS_THAT_HELP) ||
    (marks.asked && tally.asks < ASKS_THAT_HELP) ||
    (marks.offered && tally.offers < OFFERS_THAT_HELP) ||
    (marks.promised && tally.promises === 0) ||
    meetsNewGoal({ goals, marks })
  );
}

export function countLine({
  better,
  marks,
  tally,
}: {
  better: boolean;
  marks: PracticeMarks;
  tally: Tally;
}): Tally {
  const substance = hasSubstance(marks);
  // Nothing fits before something was offered, so nobody wins by saying the other person agreed.
  // A new offer stands in for the one before it, unless it's how they answer a doubt about that one,
  // and a false one takes everything back.
  const isOnTheTable = marks.fits && (marks.offered || tally.offers > 0);
  const isReplaced = marks.offered && !marks.answered;
  const hasOffer = !marks.untrue && (isOnTheTable || (tally.hasOffer && !isReplaced));

  return {
    answers: tally.answers + Number(marks.answered),
    apologies: tally.apologies + Number(marks.apologized && !substance),
    asks: tally.asks + Number(marks.asked),
    doubts: tally.doubts,
    hasOffer,
    idle: substance ? 0 : tally.idle + 1,
    isHolding: tally.isHolding && !marks.asked,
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
