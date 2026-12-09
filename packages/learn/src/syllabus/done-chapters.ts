import { type SyllabusChapter } from "./syllabus-types";

export function getDoneChapters<Chapter extends Pick<SyllabusChapter, "state">>(
  chapters: readonly Chapter[],
): Chapter[] {
  return chapters.filter((chapter) => chapter.state === "done");
}
