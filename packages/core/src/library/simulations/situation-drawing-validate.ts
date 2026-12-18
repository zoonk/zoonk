import { type Situation, type SituationChoice } from "../steps/contract/simulation-content";
import { type SituationShown, drawSituation, drawingProblem, shownAt } from "./situation-drawing";
import {
  describe,
  describeContext,
  enumerate,
  ruleOptions,
  startContexts,
} from "./situation-enumerate";
import { type SituationRunContext, runSituation } from "./situation-run";

type DrawingIssue = { code: "drawing" | "drawingHidesOutcome"; message: string };

/** The validator's budget already bounds every run; this walks the same runs again. */
const DRAWING_BUDGET = 20_000;

/**
 * The first state a screen can show that doesn't draw: on the case's facts, a carried start, a
 * rule's, a twist's or a rule's practice case.
 */
function firstProblem(situation: Situation): string | null {
  const contexts: SituationRunContext[] = [
    ...startContexts(situation).flatMap((start) =>
      ruleOptions(situation).map((rule) => ({ ...start, rule })),
    ),
    ...situation.twists.map((twist) => ({ facts: twist.facts })),
    ...situation.ruleSlots.flatMap((slot) =>
      ruleOptions(situation).map((rule) => ({ facts: slot.practice.facts, rule })),
    ),
  ];

  for (const context of contexts) {
    let found: string | null = null;

    const check = (shown: SituationShown, choices: readonly SituationChoice[]) => {
      const problem = found ? null : drawingProblem(situation, shown, context.facts);
      found ??= problem && `${describe(choices)}${describeContext(context)}: ${problem}`;
    };

    enumerate(
      situation,
      [],
      {
        budget: { left: DRAWING_BUDGET },
        context,
        onAwait: (awaiting, choices) => check(shownAt(awaiting), choices),
        onEnd: (run, choices) => check(shownAt(run), choices),
      },
      [],
    );

    if (found) {
      return found;
    }
  }

  return null;
}

function looks(situation: Situation, choices: readonly SituationChoice[]): string | null {
  const run = runSituation(situation, choices);
  const drawing = run.status === "ended" ? drawSituation(situation, shownAt(run)) : null;

  return drawing
    ? JSON.stringify(drawing, (key, value: unknown) => (key === "description" ? undefined : value))
    : null;
}

/**
 * A `drawing` view draws inside the frame at every state a screen can show, and the bite and the
 * sound end look different, so the drawing shows what the learner's move did.
 */
export function drawingIssues(situation: Situation): DrawingIssue[] {
  if (situation.view.kind !== "drawing") {
    return [];
  }

  const problem = firstProblem(situation);

  if (problem) {
    return [{ code: "drawing", message: `Drawing at ${problem}` }];
  }

  const bite = looks(situation, situation.paths.tempting);

  return bite !== null && bite === looks(situation, situation.paths.sound)
    ? [
        {
          code: "drawingHidesOutcome",
          message:
            "The tempting and sound paths end in the same drawing: draw what the outcome changes",
        },
      ]
    : [];
}
