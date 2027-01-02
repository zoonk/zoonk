import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { getSchoolsApp } from "@zoonk/core/schools/schools-app";
import { seeGivenLesson } from "@zoonk/core/schools/work/see-lesson";
import { withFileUrls } from "@zoonk/utils/user-blobs";
import { toAppSteps } from "../app-steps";
import { toApiImageUrl } from "../file-urls";

/** A school's own lesson has its pictures at an address the schools' site signed and opens. */
const SIGNED_PICTURE = "/api/lesson-pictures/";

/** A lesson as an app plays it: with what the web player works out by itself, and whole addresses. */
async function toAppLesson(lesson: PlayableLibraryLesson) {
  return withFileUrls({ ...lesson, steps: await toAppSteps(lesson.steps) }, (url) =>
    url.startsWith(SIGNED_PICTURE) ? new URL(url, getSchoolsApp()).toString() : toApiImageUrl(url),
  );
}

/** The same answer the web gets, with a lesson in the shape every one of our apps plays. */
export async function toAppAnswer({
  data,
  operation,
}: {
  data: unknown;
  operation: string;
}): Promise<unknown> {
  if (operation !== seeGivenLesson.name) {
    return data;
  }

  const { given, ...seen } = seeGivenLesson.output.parse(data);
  return { ...seen, given: given && { ...given, lesson: await toAppLesson(given.lesson) } };
}
