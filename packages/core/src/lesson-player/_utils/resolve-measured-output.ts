import { isDeepStrictEqual } from "node:util";
import { prisma } from "@zoonk/db";
import "server-only";
import { privateActivity } from "../../library/activities/activity-templates";
import { sameInput } from "../../library/activities/programs/program-input";
import { isSandboxLanguage } from "../../library/activities/programs/program-languages";
import { type LessonStepAnswer, lessonStepAnswerSchema } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";

type CodeRunnerStep = Extract<PlayableLibraryStep, { kind: "activity" }> & {
  content: { template: "codeRunner" };
};

/** A program our servers run can only be answered with what one of its runs printed. */
function runsOnServer(step: PlayableLibraryStep): step is CodeRunnerStep {
  return (
    step.kind === "activity" &&
    step.content.template === "codeRunner" &&
    isSandboxLanguage(step.content.fields.language)
  );
}

function isRevealed(answer: LessonStepAnswer): boolean {
  return answer.kind === "activity" && answer.answer.kind === "revealed";
}

function usesStoredSubmission(
  step: PlayableLibraryStep,
): step is Extract<PlayableLibraryStep, { kind: "activity" }> {
  return (
    step.kind === "activity" &&
    (step.content.template === "timeline" || privateActivity(step.content.template))
  );
}

export async function resolveMeasuredOutput({
  answer,
  savedAnswer,
  step,
  userId,
}: {
  answer: LessonStepAnswer;
  savedAnswer?: unknown;
  step: PlayableLibraryStep;
  userId: string;
}): Promise<LessonStepAnswer | null> {
  if (usesStoredSubmission(step) && savedAnswer) {
    const saved = lessonStepAnswerSchema.safeParse(savedAnswer);

    if (privateActivity(step.content.template) && !isDeepStrictEqual(saved.data, answer)) {
      return null;
    }

    return saved.success ? saved.data : null;
  }

  if (!runsOnServer(step) || isRevealed(answer)) {
    return answer;
  }

  const { input = [], language } = step.content.fields;

  const saved = lessonStepAnswerSchema.safeParse(savedAnswer);

  if (saved.success) {
    return saved.data;
  }

  if (answer.kind !== "activity" || answer.answer.kind !== "output" || !answer.answer.runId) {
    return null;
  }

  const run = await prisma.codeRun.findFirst({
    where: { finishedAt: { not: null }, id: answer.answer.runId, language, userId },
  });

  // Only a run on the activity's own input printed the output it asks for.
  if (
    run?.output === null ||
    !run?.stop ||
    run.stop === "unavailable" ||
    !sameInput(run.input, input)
  ) {
    return null;
  }

  return { ...answer, answer: { ...answer.answer, output: run.output } };
}
