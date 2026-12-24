import { isDeepStrictEqual } from "node:util";
import { listOf, prisma } from "@zoonk/db";
import "server-only";
import { sameInput } from "../../library/activities/programs/program-input";
import { isSandboxLanguage } from "../../library/activities/programs/program-languages";
import { type LessonStepAnswer, lessonStepAnswerSchema } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";
import { needsPrivateCheck } from "./private-check";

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

function usesSavedAnswer(step: PlayableLibraryStep) {
  return (
    needsPrivateCheck(step) || (step.kind === "activity" && step.content.template === "timeline")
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
  if (usesSavedAnswer(step) && savedAnswer) {
    const saved = lessonStepAnswerSchema.safeParse(savedAnswer);

    if (needsPrivateCheck(step) && !isDeepStrictEqual(saved.data, answer)) {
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

  const run = await prisma.orm.public.CodeRun.where({ id: answer.answer.runId, language, userId })
    .where((row) => row.finishedAt.isNotNull())
    .first();

  // Only a run on the activity's own input printed the output it asks for.
  if (
    run?.output === null ||
    !run?.stop ||
    run.stop === "unavailable" ||
    !sameInput(listOf(run.input), input)
  ) {
    return null;
  }

  return { ...answer, answer: { ...answer.answer, output: run.output } };
}
