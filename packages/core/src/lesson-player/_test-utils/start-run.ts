import { startLibraryLesson } from "../start-library-lesson";

export async function startRun(lessonId: string, studySessionId?: string) {
  const outcome = await startLibraryLesson({
    input: { studySessionId, timeZone: "UTC" },
    lessonId,
  });

  if (outcome.status !== "started") {
    throw new Error(`Expected a started run, got ${outcome.status}`);
  }

  return outcome.run;
}
