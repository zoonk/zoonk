import "server-only";
import { getLatePictureStepIds } from "../../lesson-player/_utils/screen-pictures";
import { type LibraryLessonRun } from "../../lesson-player/contract";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { type LoadedLesson } from "./_utils/given-content";
import { restoreOwnAnswers } from "./_utils/own-answers";
import { type HeldPart, readPlace } from "./_utils/own-part";

export type OwnRun = Pick<
  LibraryLessonRun,
  "answers" | "optionalStepIds" | "place" | "replay" | "startedAt"
>;

function findPlace(part: HeldPart["part"], lesson: PlayableLibraryLesson) {
  const place = readPlace(part);
  return lesson.steps.some(({ id }) => id === place?.stepId) ? place : undefined;
}

/** What the shared player needs to go on from where they stopped. A finished lesson opens from its start. */
export async function toOwnRun({
  held: { answers, part },
  loaded: { lesson, screens },
}: {
  held: HeldPart;
  loaded: LoadedLesson;
}): Promise<OwnRun> {
  const { createdAt: startedAt, doneAt } = part;

  return {
    answers: doneAt ? [] : await restoreOwnAnswers({ answers, lesson }),
    optionalStepIds: [...getLatePictureStepIds({ rows: screens.rows, runStartedAt: startedAt })],
    place: doneAt ? undefined : findPlace(part, lesson),
    replay: doneAt !== null,
    startedAt: startedAt.toISOString(),
  };
}
