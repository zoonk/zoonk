import { drawShapes, findLabelClash } from "../activities/templates/shapes";
import {
  type Situation,
  type SituationChoice,
  type SituationFactValues,
} from "../steps/contract/simulation-content";
import {
  type SituationRunContext,
  type SituationRunResult,
  type SituationSnapshot,
  runSituation,
} from "./situation-run";
import { factValue } from "./situation-values";

/** A state a screen shows, at the turn it's in: a beat awaiting a move, or a run's end. */
export type SituationShown = { state: SituationSnapshot; turn: number };

export type SituationDrawing = NonNullable<ReturnType<typeof drawShapes>>;

export function shownAt(
  result: Exclude<SituationRunResult, { status: "invalid" }>,
): SituationShown {
  return result.status === "awaiting"
    ? { state: result.state, turn: result.beat.turn }
    : { state: result.state, turn: result.state.trace.at(-1)?.turn ?? 0 };
}

/**
 * What a deciding screen draws: the moves played and the pick, unless the pick ends the run, so
 * the drawing never shows an outcome before the learner asks to see it.
 */
export function shownBeforeEnd(
  situation: Situation,
  choices: readonly SituationChoice[],
  context: SituationRunContext = {},
): SituationShown | null {
  for (let count = choices.length; count >= 0; count -= 1) {
    const result = runSituation(situation, choices.slice(0, count), context);

    if (result.status === "awaiting") {
      return shownAt(result);
    }
  }

  return null;
}

/** The situation's `drawing` view at a state, or null when it has none or a mark can't be drawn. */
export function drawSituation(
  situation: Situation,
  shown: SituationShown,
  facts?: SituationFactValues,
): SituationDrawing | null {
  const { view } = situation;

  if (view.kind !== "drawing") {
    return null;
  }

  const factValues = Object.fromEntries(
    situation.facts.map((fact) => [fact.id, factValue(facts?.[fact.id] ?? fact.value, shown.turn)]),
  );

  return drawShapes(view, { ...factValues, ...shown.state.values, turn: shown.turn });
}

/** Why a drawn state fails: a mark outside the frame or undefined, or two labels that clash. */
export function drawingProblem(
  situation: Situation,
  shown: SituationShown,
  facts?: SituationFactValues,
): string | null {
  const drawing = drawSituation(situation, shown, facts);

  if (!drawing) {
    return "a mark is undefined or outside 320 × 200";
  }

  const clash = findLabelClash(drawing);
  return clash ? `labels "${clash[0]}" and "${clash[1]}" cover each other` : null;
}
