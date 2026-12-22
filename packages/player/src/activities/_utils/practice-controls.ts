import {
  type ActivityAnswer,
  activityAnswerSchema,
  submittedControls,
} from "@zoonk/core/library/activities/activity-answer-schema";
import { numericSubmission } from "@zoonk/core/library/activities/activity-answers";
import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import {
  type ActivityStepContent,
  getActivityTemplate,
} from "@zoonk/core/library/activities/activity-templates";
import { completeScene } from "@zoonk/core/library/activities/templates/scene";
import { activityRenderers } from "../activity-registry";
import { type ActivityStepProps } from "../activity-renderer";

export function controlAnswer(values: Record<string, number>): ActivityAnswer {
  return {
    inputs: Object.entries(values).map(([name, value]) => ({ name, value })),
    kind: "inputs",
  };
}

export function controlPositions(answer: ActivityAnswer | null): Record<string, number> {
  return submittedControls(answer) ?? {};
}

export function practiceReady(content: ActivityStepContent, answer: ActivityAnswer) {
  if (content.template === "scene") {
    return answer.kind === "scene" && completeScene(content.fields, answer);
  }

  if (answer.kind === "revealed") {
    return content.check.kind !== "explore";
  }

  const state = getActivityTemplate(content.template)?.readAnswer(content.fields, answer);

  if (state !== undefined) {
    return Boolean(state?.valid && state.complete);
  }

  return (
    content.check.kind !== "explore" &&
    (content.check.kind !== "numeric" || numericSubmission(content, answer) !== null)
  );
}

export function numericDistance(content: ActivityStepContent, answer: ActivityAnswer | null) {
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

export function expectedInputs(content: ActivityStepProps["content"]) {
  if (!content.practice || content.check.kind !== "numeric") {
    return false;
  }

  const expected = getActivityExpected(content);
  return expected?.kind === "numeric" && expected.inputs !== undefined;
}

export function canvasKey(
  content: ActivityStepProps["content"],
  answer: ActivityStepProps["answer"],
) {
  return answer?.kind === "revealed" &&
    content.practice &&
    !activityRenderers[content.template].sandbox
    ? "solution"
    : "task";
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

  const renderer = activityRenderers[content.template];
  const custom = renderer.canvasAnswer(content, answer, shownAnswer);

  if (custom !== undefined) {
    return custom;
  }

  if (
    content.practice &&
    answer?.kind === "revealed" &&
    expected?.kind === "interaction" &&
    !renderer.sandbox
  ) {
    const solution = activityAnswerSchema.safeParse(expected.answer);
    return solution.success ? solution.data : null;
  }

  return answer;
}
