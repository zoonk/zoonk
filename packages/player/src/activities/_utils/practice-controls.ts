import {
  type ActivityAnswer,
  activityAnswerSchema,
} from "@zoonk/core/library/activities/activity-answer-schema";
import { numericSubmission } from "@zoonk/core/library/activities/activity-answers";
import { type getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import {
  type ActivityStepContent,
  getActivityTemplate,
} from "@zoonk/core/library/activities/activity-templates";
import { readRegions } from "@zoonk/core/library/activities/map-regions";
import { type ActivityStepProps } from "../activity-renderer";

export function controlAnswer(values: Record<string, number>): ActivityAnswer {
  return {
    inputs: Object.entries(values).map(([name, value]) => ({ name, value })),
    kind: "inputs",
  };
}

export function controlPositions(answer: ActivityAnswer | null): Record<string, number> {
  return answer?.kind === "inputs"
    ? Object.fromEntries(answer.inputs.map(({ name, value }) => [name, value]))
    : {};
}

export function practiceReady(content: ActivityStepContent, answer: ActivityAnswer) {
  if (answer.kind === "revealed") {
    return true;
  }

  if (content.template === "mapExplorer" && content.fields.target) {
    return readRegions({
      answer,
      baseMapId: content.fields.baseMapId,
      target: content.fields.target,
    }).complete;
  }

  if (content.template === "sheet") {
    const state = getActivityTemplate(content.template)?.read(
      content.fields,
      controlPositions(answer),
    );

    return Boolean(state?.valid && state.complete);
  }

  return content.check.kind !== "numeric" || numericSubmission(content, answer) !== null;
}

export function distanceToGoal(content: ActivityStepContent, answer: ActivityAnswer | null) {
  if (content.template === "mapExplorer" && content.fields.target) {
    return content.fields.target.count - (answer?.kind === "selection" ? answer.ids.length : 0);
  }

  if (content.template === "sheet") {
    const initial = Object.fromEntries(
      content.fields.rows.filter((row) => row.edit).map((row) => [row.id, row.initial]),
    );

    const state = getActivityTemplate("sheet")?.read(content.fields, {
      ...initial,
      ...controlPositions(answer),
    });

    return state?.readings.kind === "sheet" ? Math.abs(state.readings.remainder) : Infinity;
  }

  if (content.check.kind === "numeric") {
    const value = answer
      ? numericSubmission(content, answer)
      : getActivityTemplate(content.template)?.computeValue(content.fields, {
          inputs: {},
          output: content.check.output ?? null,
        });

    return value === null || value === undefined
      ? Infinity
      : Math.abs(value - content.check.answer);
  }

  return Infinity;
}

export function answerOnCanvas({
  answer,
  content,
  shownAnswer,
  expected,
}: Pick<ActivityStepProps, "answer" | "content"> & {
  shownAnswer: ActivityStepProps["answer"];
  expected: ReturnType<typeof getActivityExpected>;
}) {
  if (answer?.kind === "revealed" && expected?.kind === "numeric") {
    return expected.inputs
      ? { inputs: expected.inputs, kind: "inputs" as const }
      : { kind: "numeric" as const, value: expected.value };
  }

  if (
    content.practice &&
    answer?.kind === "revealed" &&
    expected?.kind === "interaction" &&
    content.template !== "codeRunner" &&
    content.template !== "sqlPlayground"
  ) {
    if (content.template === "patternTester") {
      return { kind: "pattern" as const, pattern: content.fields.solution };
    }

    if (content.template === "mapExplorer" && content.fields.target) {
      return answer;
    }

    const solution = activityAnswerSchema.safeParse(expected.answer);
    return solution.success ? solution.data : null;
  }

  return content.template === "formulaModel" ? shownAnswer : answer;
}
