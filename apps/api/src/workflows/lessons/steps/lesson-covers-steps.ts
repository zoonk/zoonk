import { holdChapterCovers } from "@zoonk/core/brands/billing/hold-chapter-covers";
import {
  type ChapterCovers,
  draftChapterCovers,
  saveChapterCovers,
} from "@zoonk/core/library/lessons/lesson-cover-writing";
import { type CoversAhead, listCoversAhead } from "@zoonk/core/lookahead/covers-ahead";

export async function listCoversAheadStep(goalId: string): Promise<CoversAhead | null> {
  "use step";

  return listCoversAhead(goalId);
}

export async function holdChapterCoversStep(input: Parameters<typeof holdChapterCovers>[0]) {
  "use step";

  return holdChapterCovers(input);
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
