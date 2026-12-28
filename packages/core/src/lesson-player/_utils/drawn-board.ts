import { type ActivityAnswer } from "../../library/activities/activity-answer-schema";
import { type ActivityStepContent } from "../../library/activities/activity-templates";
import { type PlayableLibraryStep } from "../playable-lesson";

/** The situations of a board drawn from its lesson, each asked and put right on its own; null elsewhere. */
function drawnSituations(content: ActivityStepContent) {
  return content.template === "categorize" && content.fields.drawn ? content.fields.items : null;
}

/** How many questions an activity asks: a drawn board asks one for each of its situations. */
export function countAsked(content: ActivityStepContent): number {
  return drawnSituations(content)?.length ?? 1;
}

/** The share of a drawn board's situations that went to their place on the first tap. */
export function gradeDrawnBoard(
  content: ActivityStepContent,
  answer: ActivityAnswer,
): { score: number } | null {
  const situations = drawnSituations(content);

  if (!situations || answer.kind !== "assignment") {
    return null;
  }

  const right = situations.filter(({ groupId, id }) => answer.pairs[id] === groupId);
  return { score: right.length / situations.length };
}

/** The notebook keeps one screen without its lesson's drawing, so a drawn board is asked in words. */
export function withoutDrawing(step: PlayableLibraryStep): PlayableLibraryStep {
  if (step.kind !== "activity" || step.content.template !== "categorize") {
    return step;
  }

  const { drawn: _drawn, ...fields } = step.content.fields;
  return { ...step, content: { ...step.content, fields } };
}
