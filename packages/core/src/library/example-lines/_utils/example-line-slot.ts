import { type StepContentByKind } from "../../steps/contract/step-contract";

type ExplanationContent = StepContentByKind["explanation"];

/** A lesson taught on a drawing or a tool says what it is, then what it's for. */
const USES_POSITION = 1;

/**
 * Where a screen has room for the learner's own example. A new lesson's is always the end of the
 * places its idea is used in, so nothing has to mark it when it's written; earlier lessons marked
 * theirs. `opening` is the first screen's words, which say what the idea is.
 */
export function getExampleLineSlot({
  content,
  opening,
  position,
}: {
  content: ExplanationContent;
  opening?: string;
  position: number;
}): ExplanationContent["exampleLineSlot"] {
  const { drawn, exampleLineSlot } = content;

  return position === USES_POSITION && drawn?.kind === "uses"
    ? { idea: opening ?? drawn.text }
    : exampleLineSlot;
}

/** The screen as its players get it, which ask for a learner's example only where there's a slot. */
export function withExampleLineSlot<T extends { content: ExplanationContent; position: number }>(
  step: T,
): T {
  const exampleLineSlot = getExampleLineSlot(step);
  return exampleLineSlot ? { ...step, content: { ...step.content, exampleLineSlot } } : step;
}
