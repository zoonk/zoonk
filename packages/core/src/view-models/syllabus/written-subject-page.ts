import { type WritingPrompt } from "../../exams/essays/writing-contract";

/** A written test's page in the plan, where its past answers and its next one are. */
export type WrittenSubjectPage = { key: string; part: string; taskKeys: readonly string[] };

/** The page that lists an answer, by the same match that puts the answer on it. */
export function findWrittenSubjectKey(
  pages: readonly WrittenSubjectPage[],
  writing: Pick<WritingPrompt, "part" | "taskKey">,
): string | null {
  const page = pages.find(
    ({ part, taskKeys }) => part === writing.part || taskKeys.includes(writing.taskKey),
  );

  return page?.key ?? null;
}
