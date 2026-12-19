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
import { readMarks } from "@zoonk/core/library/activities/excerpt-passages";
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

  if (content.template === "markText") {
    return answer.kind === "selection" && readMarks(content.fields, answer.ids).complete;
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
  if (content.template === "markText") {
    const { missed, wrong } = readMarks(
      content.fields,
      answer?.kind === "selection" ? answer.ids : [],
    ).readings;

    return missed.length + wrong.length;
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

    const solution = activityAnswerSchema.safeParse(expected.answer);
    return solution.success ? solution.data : null;
  }

  return content.template === "formulaModel" ? shownAnswer : answer;
}
