import { type ActivityAnswer } from "../activity-answer-schema";
import { type GuideTurn, type PracticeGuide } from "./guide-contract";
import { type TurnWork, isGraded, isRightAtOnce, readTurn } from "./turn-progress";

type PlayedTurns = Extract<ActivityAnswer, { kind: "turns" }>;

/** The one press that missed and what was right, when words can say both. */
function nameMiss({ move }: GuideTurn, { presses }: TurnWork) {
  if (move.kind !== "pick" || move.isCode) {
    return null;
  }

  const pressed = move.options.find((option) => option.id === presses[0]);
  const right = move.options.find((option) => option.isCorrect);
  return pressed && right ? { pressed: pressed.text, right: right.text } : null;
}

const MIN_TURNS_FOR_A_SLIP = 4;

const NOT_JUDGED = { isCorrect: false, isJudged: false, missed: [], onlyMiss: null, score: null };

/**
 * Right at the first press, turn by turn. One slip in four or more still counts as knowing it.
 * A turn the app did for the learner is help, never a miss. Turns that don't finish today's guide
 * were played on an earlier one, so they're done and not judged. Null for a practice that ends in
 * its own tool's goal, which takes that tool's answer.
 */
export function gradeTurns({ turns }: PracticeGuide, answer: PlayedTurns) {
  if (turns.some(({ move }) => move.kind === "tool" && move.hasGoal)) {
    return null;
  }

  // The first time a turn is named is the one that counts.
  const played = new Map(answer.turns.toReversed().map((turn) => [turn.id, turn]));

  const graded = turns
    .filter((turn) => isGraded(turn))
    .map((turn) => ({ turn, work: played.get(turn.id) ?? { presses: [], shown: false } }));

  if (graded.some(({ turn, work }) => !readTurn(turn, work).isDone)) {
    return NOT_JUDGED;
  }

  const own = graded.filter(({ work }) => !work.shown);
  const misses = own.filter(({ turn, work }) => !isRightAtOnce(turn, work));
  const [miss] = misses;
  const slips = own.length >= MIN_TURNS_FOR_A_SLIP ? 1 : 0;

  return {
    isCorrect: misses.length <= slips,
    /** Every turn was the app's, so there's nothing of the learner's to judge. */
    isJudged: own.length > 0,
    missed: misses.map(({ turn }) => turn.id),
    onlyMiss: miss && misses.length === 1 ? nameMiss(miss.turn, miss.work) : null,
    score: own.length === 0 ? null : (own.length - misses.length) / own.length,
  };
}
