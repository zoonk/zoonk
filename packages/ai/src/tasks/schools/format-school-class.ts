import { type CurriculumPart } from "../_utils/lesson-curriculum";

/** A lesson of the unit as the class's writer sees it. */
export type ClassLesson = { canDo: string; cases: string[]; ideas: string[]; title: string };

export type ClassFix<Draft> = { draft: Draft; problems: readonly string[] };

/** What every task about one class reads first. */
export type ClassContext = {
  country: string | null;
  grade: string;
  /** Every part of the item. */
  parts: readonly CurriculumPart[];
  /** Formatted excerpts of the unit's official documents. */
  sources?: string;
  subject: string;
};

export function formatParts(name: string, parts: readonly CurriculumPart[]): string {
  const lines = parts.map(({ asks, example }, index) =>
    [`${index + 1}. "${asks}"`, example && `   Its official example: "${example}"`]
      .filter(Boolean)
      .join("\n"),
  );

  return `${name}:\n${lines.length > 0 ? lines.join("\n") : "none"}`;
}

export function formatClassLessons(lessons: readonly ClassLesson[]): string {
  if (lessons.length === 0) {
    return "LESSONS: none";
  }

  const lines = lessons.map(
    ({ canDo, cases, ideas, title }) =>
      `- ${title}: ${canDo}\n  Ideas: ${ideas.join(" ")}\n  Cases: ${cases.join(" ")}`,
  );

  return `LESSONS:\n${lines.join("\n")}`;
}

export function formatSources(sources: string | undefined): string[] {
  return sources ? [`SOURCES:\n${sources}`] : [];
}

/** What the last reading found, for a reader who gets the text again after its fix. */
export function formatEarlier(earlier: readonly string[] | undefined): string[] {
  return earlier ? [`EARLIER:\n${earlier.map((problem) => `- ${problem}`).join("\n")}`] : [];
}

export function formatFix<Draft>(fix: ClassFix<Draft> | undefined): string[] {
  return fix
    ? [
        `DRAFT:\n${JSON.stringify(fix.draft, null, 1)}`,
        `PROBLEMS:\n${fix.problems.map((problem) => `- ${problem}`).join("\n")}`,
      ]
    : [];
}
