import { activityAnswerSchema } from "@zoonk/core/library/activities/activity-answer-schema";
import { type getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { activityRenderers } from "../activity-registry";
import { type ActivityStepProps } from "../activity-renderer";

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
