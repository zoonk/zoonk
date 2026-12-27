import { type DrawingBook, type DrawingMove } from "@zoonk/core/library/drawings/drawing-contract";
import { type DrawnExplanationOf } from "@zoonk/core/library/drawings/drawn-contract";
import { type VerdictTone } from "@zoonk/learn/_components/verdict-bar";

type DrawnTryScreen = DrawnExplanationOf<"try">;

/**
 * `open`: nothing tried here yet. `running`: it's happening. `half`: a try that takes more than one
 * touch isn't whole yet. `answered`: what came out has been said, and `replaying` shows it again.
 */
export type Attempt = {
  place: number;
  run: number;
  stage: "answered" | "half" | "open" | "replaying" | "running";
};

export type AttemptAction =
  | { drawing: DrawingBook; drawn: DrawnTryScreen; type: "settled" }
  | { drawn: DrawnTryScreen; place: number; type: "moved" }
  | { type: "pressed" }
  | { type: "replayed" }
  | { type: "stopped" };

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

/** With a surprise behind a button the move is already made, so there's only the button. */
export function getTryMoves(
  { moves, press, surprise }: DrawnTryScreen,
  all: readonly DrawingMove[],
): readonly DrawingMove[] {
  if (surprise && press !== null) {
    return [];
  }

  return moves ? all.filter(({ id }) => moves.includes(id)) : all;
}

export function reduceAttempt(attempt: Attempt, action: AttemptAction): Attempt {
  const { place, run, stage } = attempt;

  switch (action.type) {
    case "moved":
      return {
        place: action.place,
        run: run + 1,
        stage: action.drawn.press === null ? "running" : "open",
      };
    case "pressed":
      return { place, run: run + 1, stage: "running" };
    case "replayed":
      return { place, run: run + 1, stage: "replaying" };
    case "settled": {
      if (stage === "replaying") {
        return { ...attempt, stage: "answered" };
      }

      if (stage !== "running") {
        return attempt;
      }

      const { drawing, drawn } = action;
      const isHalf = drawn.press === null && drawing.places[place]?.half === true;

      return {
        ...attempt,
        stage: isHalf && !drawn.works.places.includes(place) ? "half" : "answered",
      };
    }
    case "stopped":
      return stage === "half" ? { ...attempt, stage: "answered" } : attempt;
    default:
      return action satisfies never;
  }
}
