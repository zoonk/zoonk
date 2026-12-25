import { page } from "vitest/browser";
import { type LessonPlayerAdapters, type PlayableLibraryStep } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";
import { buildAdapters, renderLessonPlayer, runAnswer, startedRun } from "./render-lesson-player";

/** Comes back to a lesson after answering its first screen, and goes back to that screen. */
export async function reopenAnswered({
  adapters: overrides,
  languages,
  step,
  ...saved
}: Omit<Parameters<typeof runAnswer>[0], "stepId"> & {
  adapters?: Partial<LessonPlayerAdapters>;
  languages?: Parameters<typeof buildLesson>[1];
  step: PlayableLibraryStep;
}) {
  const lesson = buildLesson([step, teachingStep("explanation"), teachingStep("check")], languages);

  const resume = [runAnswer({ ...saved, stepId: step.id })];

  const adapters = buildAdapters(lesson, {
    startLesson: () => Promise.resolve(startedRun({ answers: resume })),
    ...overrides,
  });

  renderLessonPlayer({ adapters, lesson, resume });
  await page.getByRole("button", { name: "Previous screen" }).click();

  return adapters;
}
