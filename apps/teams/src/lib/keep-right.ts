import "server-only";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { openLessonToKeep, seeToKeepRight } from "@zoonk/core/teams/results/keep-right";
import { readyOrMissing } from "./ready-or-missing";

export async function getKeptCourse({
  company,
  trainingId,
}: {
  company: string;
  trainingId: string;
}) {
  "use cache: private";
  return readyOrMissing(await askTeams(seeToKeepRight, { company, input: { trainingId } }));
}

/** Null for whoever can't say if its course is still right. */
export async function getKeptLesson(asked: {
  company: string;
  lessonId: string;
  trainingId: string;
}) {
  "use cache: private";
  return openLessonToKeep(asked);
}
