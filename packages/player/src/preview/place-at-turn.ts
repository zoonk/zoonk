import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type PlayableActivityStep } from "@zoonk/core/lesson-player/playable-lesson";
import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type GuideTurn } from "@zoonk/core/library/activities/guide/guide-contract";
import { finishTurn } from "@zoonk/core/library/activities/guide/turn-progress";
import { GUIDE_WORK_KEY, type GuideWork } from "../guide/guide-work";

/** One turn of a practice, by its id, with what the learner has done on it. */
export type ShownTurn = {
  /** The whole tool's work, on the turn that hands it over. */
  answer?: ActivityAnswer | null;
  /** Where the turn's control stands, or what its field holds. */
  at?: string;
  id: string;
  presses?: readonly string[];
};

/** What finishes a turn, the first screen's Run or Listen included. */
function finish(turn: GuideTurn): string[] {
  const { move } = turn;

  return move.kind === "look" && move.press !== "continue"
    ? [move.press]
    : finishTurn(turn, { presses: [], shown: false });
}

/** Opens a lesson on one turn of a practice, with the turns before it done. */
export function placeAtTurn(
  step: PlayableActivityStep,
  { answer = null, at, id, presses = [] }: ShownTurn,
): LessonPlace {
  const turns = step.guide?.turns ?? [];
  const index = turns.findIndex((turn) => turn.id === id);

  if (index === -1) {
    throw new Error(`No turn ${id}, only ${turns.map((turn) => turn.id).join(", ")}`);
  }

  const before: Record<string, string[]> = Object.fromEntries(
    turns.slice(0, index).map((turn) => [turn.id, finish(turn)]),
  );

  const work: GuideWork = {
    at: index,
    presses: { ...before, [id]: [...presses] },
    shown: [],
    typing: at === undefined ? {} : { [id]: at },
  };

  return {
    atMap: false,
    draft: { answer, revision: 1, shown: 0, work: { [GUIDE_WORK_KEY]: JSON.stringify(work) } },
    examples: [],
    guesses: [],
    missing: [],
    samples: [],
    stepId: step.id,
    view: "exercise",
  };
}
