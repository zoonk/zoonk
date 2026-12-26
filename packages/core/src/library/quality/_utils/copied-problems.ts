import { type LessonCurriculum } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { findCopiedRuns, listOfficialTexts } from "../../sources/copied-words";
import { getScreenTexts } from "./screen-texts";

/** A lesson for schools says what its sources and its curriculum say in words of its own. */
export function getCopiedProblems({
  curriculum,
  screens,
  sources,
}: {
  curriculum: Pick<LessonCurriculum, "items"> | undefined;
  screens: readonly WrittenScreen[];
  sources: Parameters<typeof listOfficialTexts>[1];
}): { code: "copied"; problem: string; screen: number }[] {
  if (!curriculum) {
    return [];
  }

  const texts = listOfficialTexts(curriculum.items, sources);

  return screens.flatMap((screen, index) =>
    getScreenTexts(screen)
      .flatMap(({ text }) => findCopiedRuns({ sources: texts, text }))
      .map((run) => ({
        code: "copied",
        problem: `Copies its source word for word: "${run}". Say it in your own words.`,
        screen: index,
      })),
  );
}
