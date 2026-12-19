import { type ActivityExpected } from "./activity-expected-answer";
import {
  type ActivityStepContent,
  type ExploreActivityContent,
  exploresSolved,
  getActivityTemplate,
} from "./activity-templates";

function solutionInputs(content: ActivityStepContent) {
  const { check, fields, template } = content;

  if (!content.practice || check.kind !== "numeric") {
    return;
  }

  const target = new Map(check.inputs?.map(({ name, value }) => [name, value]));

  if (template === "sheet") {
    return fields.rows
      .filter((row) => row.edit)
      .map((row) => ({ name: row.id, value: check.answer }));
  }

  if (template === "formulaModel") {
    return [
      ...fields.variables.map(({ name, initial }) => ({
        name,
        value: target.get(name) ?? initial,
      })),
      ...(fields.events ?? []).map(({ name }) => ({ name, value: target.get(name) ?? 0 })),
    ];
  }

  if (template === "unitCircle") {
    return [{ name: "angle", value: target.get("angle") ?? fields.startAngle }];
  }

  if (template === "distributionExplorer") {
    return [
      { name: "from", value: fields.target.from },
      { name: "to", value: fields.target.to },
    ];
  }
}

export function getActivityExpected(content: ActivityStepContent): ActivityExpected | null {
  const { check } = content;

  if (check.kind === "choice") {
    const correct = check.options.find((option) => option.isCorrect);
    return correct ? { kind: "choice", optionId: correct.id } : null;
  }

  if (check.kind === "numeric") {
    const inputs = solutionInputs(content);
    return { ...(inputs && { inputs }), kind: "numeric", value: check.answer };
  }

  if (check.kind === "explore") {
    return null;
  }

  const answer = getActivityTemplate(content.template)?.computeExpected(content.fields) ?? null;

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
