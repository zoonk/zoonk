import { type DrawingMove } from "@zoonk/core/library/drawings/drawing-contract";
import { type DrawnExplanationOf } from "@zoonk/core/library/drawings/drawn-contract";
import { type VerdictTone } from "@zoonk/learn/_components/verdict-bar";

type DrawnTryScreen = DrawnExplanationOf<"try">;

/**
 * `open`: nothing tried here yet. `running`: it's happening. `answered`: what came out has been said,
 * and `replaying` shows it again.
 */
export type Attempt = {
  place: number;
  run: number;
  stage: "answered" | "open" | "replaying" | "running";
};

export type AttemptAction =
  | { place: number; type: "moved" }
  | { type: "pressed" | "replayed" | "settled" };

export type TryAnswer = { isDone: boolean; line: string; tone: VerdictTone; word: string };

/** What comes out of a surprise is the lesson's idea, so it's nobody's hit or miss. */
export function getTryAnswer(drawn: DrawnTryScreen, place: number): TryAnswer | null {
  const { misses, other, surprise, works } = drawn;

  if (works.places.includes(place)) {
    return { ...works, isDone: true, tone: surprise ? "neutral" : "right" };
  }

  const miss = misses.find(({ places }) => places.includes(place)) ?? other;
  return miss ? { ...miss, isDone: false, tone: surprise ? "neutral" : "almost" } : null;
}

/** On a surprise the move is already made, so there's only the button. */
export function getTryMoves(
  { moves, surprise }: DrawnTryScreen,
  all: readonly DrawingMove[],
): readonly DrawingMove[] {
  if (surprise) {
    return [];
  }

  return moves ? all.filter(({ id }) => moves.includes(id)) : all;
}

export function reduceAttempt(attempt: Attempt, action: AttemptAction): Attempt {
  const { place, run, stage } = attempt;

  switch (action.type) {
    case "moved":
      return { place: action.place, run: run + 1, stage: "open" };
    case "pressed":
      return { place, run: run + 1, stage: "running" };
    case "replayed":
      return { place, run: run + 1, stage: "replaying" };
    case "settled":
      return stage === "open" ? attempt : { ...attempt, stage: "answered" };
    default:
      return action satisfies never;
  }
}
