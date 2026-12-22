import {
  type ActivityAnswer,
  submittedControls,
} from "../../library/activities/activity-answer-schema";
import { checkActivityAnswer } from "../../library/activities/activity-answers";
import { type ActivityStepContent } from "../../library/activities/activity-templates";
import { combinations } from "../../library/activities/templates/_utils/combinations";
import { positions } from "../../library/activities/templates/_utils/model-controls";
import { evaluateOrNull } from "../../library/activities/templates/_utils/template-helpers";
import { contactY } from "../../library/activities/templates/repotting";

export function setupReadings(content: ActivityStepContent, answer?: ActivityAnswer) {
  if (
    content.template !== "formulaModel" ||
    !content.fields.setup ||
    content.check.kind !== "numeric"
  ) {
    return {};
  }

  const inputs = answer?.kind === "inputs" ? answer.inputs : content.check.inputs;

  if (!inputs) {
    return {};
  }

  const { variables } = content.fields;
  const expression = contactY(content.fields);

  if (!expression) {
    return {};
  }

  const y = evaluateOrNull(expression, submittedControls({ inputs, kind: "inputs" }) ?? {});

  if (y === null) {
    return {};
  }

  if (!answer || !checkActivityAnswer(content, answer)) {
    return { readings: { inputs, kind: "setup" as const, y } };
  }

  const rows = combinations(
    variables.map((variable) =>
      positions(variable).map((value) => ({ name: variable.name, value })),
    ),
  );

  const heights = rows?.flatMap((row) => {
    const candidate = { inputs: row, kind: "inputs" as const };

    if (!checkActivityAnswer(content, candidate)) {
      return [];
    }

    return evaluateOrNull(expression, submittedControls(candidate) ?? {}) ?? [];
  });

  if (!heights?.length) {
    return {};
  }

  return {
    readings: {
      inputs,
      kind: "setup" as const,
      maxY: Math.max(...heights),
      minY: Math.min(...heights),
      y,
    },
  };
}
