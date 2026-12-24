import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { findCopiedRuns } from "../../sources/copied-words";
import { getScreenTexts } from "./screen-texts";

/** A lesson for schools says what its sources say in words of its own. */
export function getCopiedProblems({
  screens,
  sources,
}: {
  screens: readonly WrittenScreen[];
  sources: string;
}): { code: "copied"; problem: string; screen: number }[] {
  return screens.flatMap((screen, index) =>
    getScreenTexts(screen)
      .flatMap(({ text }) => findCopiedRuns({ sources, text }))
      .map((run) => ({
        code: "copied",
        problem: `Copies its source word for word: "${run}". Say it in your own words.`,
        screen: index,
      })),
  );
}
