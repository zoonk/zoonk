import {
  type ChapterCovers,
  draftChapterCovers,
  saveChapterCovers,
} from "@zoonk/core/library/lessons/lesson-cover-writing";
import { findCourseChaptersOwingCovers } from "@zoonk/core/library/lessons/owed-covers";
import { type CoversAhead, listCoversAhead } from "@zoonk/core/lookahead/covers-ahead";

export async function listCoversAheadStep(goalId: string): Promise<CoversAhead | null> {
  "use step";

  return listCoversAhead(goalId);
}

export async function listCourseCoversStep(courseId: string): Promise<string[]> {
  "use step";

  return findCourseChaptersOwingCovers(courseId);
}

export async function draftChapterCoversStep(
  input: Parameters<typeof draftChapterCovers>[0],
): Promise<ChapterCovers | null> {
  "use step";

  return draftChapterCovers(input);
}

export async function saveChapterCoversStep(covers: ChapterCovers) {
  "use step";

  return saveChapterCovers(covers);
}
