import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { removeCodeFences } from "@zoonk/utils/code-fence";
import { removeMarkdownTables } from "@zoonk/utils/markdown-table";
import { toPlainLine } from "@zoonk/utils/text-repairs";

type Step = PlayableLibraryLesson["steps"][number];
type Activity = Extract<Step, { kind: "activity" }>["content"];

/** Each group of a sort with the cases that go in it, and what's said after. Null for any other screen. */
export function readSort({ check, fields, template }: Activity) {
  if (template !== "categorize" || check.kind !== "interaction") {
    return null;
  }

  const { groups, items } = fields;

  return {
    groups: groups.map(({ id, label }) => ({
      cases: items.filter(({ groupId }) => groupId === id),
      id,
      label,
    })),
    reveal: check.explanation,
  };
}

function getStepLines(step: Step): string[] {
  if (step.kind === "explanation") {
    return [step.content.title, step.content.text].filter((line) => line !== undefined);
  }

  if (step.kind === "hook") {
    return step.content.variant === "guess"
      ? [step.content.question, step.content.reveal]
      : [step.content.text];
  }

  if (step.kind === "activity") {
    return [step.content.prompt, readSort(step.content)?.reveal ?? ""];
  }

  return [];
}

/** What a screen says in words, for a line somewhere else: its code and tables stay on it. */
export const getStepWords = (step: Step) =>
  getStepLines(step)
    .map((line) => toPlainLine(removeMarkdownTables(removeCodeFences(line))))
    .join(" ");

export function getLessonDescription({ description, steps }: PlayableLibraryLesson): string {
  return description.trim() || (steps[0] ? getStepWords(steps[0]) : "");
}
