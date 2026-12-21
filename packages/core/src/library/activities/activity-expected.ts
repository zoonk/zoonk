import { type ActivityAnswer } from "./activity-answer-schema";
import { type ActivityExpected } from "./activity-expected-answer";
import {
  type ActivityStepContent,
  type ExploreActivityContent,
  exploresSolved,
  getActivityTemplate,
} from "./activity-templates";

export function solutionInputs(content: ActivityStepContent, purpose: "hints" | "reveal") {
  const { check, fields, template } = content;

  if (!content.practice || check.kind !== "numeric") {
    return;
  }

  return getActivityTemplate(template)?.controls?.solution(fields, check, purpose);
}

export function getActivityExpected(
  content: ActivityStepContent,
  submitted?: ActivityAnswer,
): ActivityExpected | null {
  const { check } = content;

  if (check.kind === "choice") {
    const correct = check.options.find((option) => option.isCorrect);
    return correct ? { kind: "choice", optionId: correct.id } : null;
  }

  if (check.kind === "numeric") {
    const inputs = solutionInputs(content, "reveal");
    return { ...(inputs && { inputs }), kind: "numeric", value: check.answer };
  }

  if (check.kind === "explore") {
    return null;
  }

  const answer =
    getActivityTemplate(content.template)?.computeExpected(content.fields, submitted) ?? null;

  if (answer && content.template === "categorize") {
    return {
      answer,
      kind: "interaction",
      reasons: Object.fromEntries(content.fields.items.map((item) => [item.id, item.why])),
    };
  }

  return answer ? { answer, kind: "interaction" } : null;
}

/** An explanation's explore shows its solved end state when its template checks only that end state. */
export function getExploreExpected(explore: ExploreActivityContent): ActivityExpected | null {
  if (!exploresSolved(explore.template)) {
    return null;
  }

  return getActivityExpected({
    ...explore,
    check: { explanation: "", kind: "interaction" },
    prompt: "",
  });
}
