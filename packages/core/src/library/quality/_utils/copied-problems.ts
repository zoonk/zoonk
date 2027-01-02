import { type LessonCurriculum } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { findCopiedRuns, listOfficialTexts } from "../../sources/copied-words";

function listTexts(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }

  return typeof value === "object" && value !== null
    ? Object.values(value).flatMap((child) => listTexts(child))
    : [];
}

/** A lesson for schools says what its sources and its curriculum say in words of its own. */
export function findCopiedProblems({
  curriculum,
  lesson,
  sources,
}: {
  curriculum: Pick<LessonCurriculum, "items"> | undefined;
  lesson: unknown;
  sources?: Parameters<typeof listOfficialTexts>[1];
}): string[] {
  if (!curriculum || !lesson) {
    return [];
  }

  const official = listOfficialTexts(curriculum.items, sources);

  return listTexts(lesson)
    .flatMap((text) => findCopiedRuns({ sources: official, text }))
    .map(
      (run) =>
        `the lesson copies the official text word for word: “${run}”. Say it in words of its own`,
    );
}
