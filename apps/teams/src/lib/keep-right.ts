import "server-only";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import {
  listToKeepRight,
  openLessonToKeep,
  seeToKeepRight,
} from "@zoonk/core/teams/results/keep-right";
import { readyOrMissing } from "./ready-or-missing";

/** The courses that wait for this person to say if they're still right. */
export async function getToKeepRight(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listToKeepRight, { company, input: {} }));
}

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
