import { type PlayableLibraryLesson } from "../../../lesson-player/playable-lesson";

/** What a screen says of itself and nobody reads. */
const UNSAID = new Set(["audience", "kind", "language", "template", "type", "url", "variant"]);

function isSaid(key: string): boolean {
  return !UNSAID.has(key) && !/(?:^id|Ids?|Url)$/u.test(key);
}

function readWords(value: unknown): string[] {
  if (typeof value === "string") {
    return value.trim() ? [value.trim()] : [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item) => readWords(item));
  }

  if (typeof value !== "object" || value === null) {
    return [];
  }

  const words = Object.entries(value).flatMap(([key, item]) =>
    isSaid(key) ? readWords(item) : [],
  );

  return "isCorrect" in value && value.isCorrect === true ? words.with(0, `✓ ${words[0]}`) : words;
}

/** Every word of a lesson at one version, screen by screen, as a proof keeps it for whoever asks years later. */
export function toLessonWords({ steps, title }: Pick<PlayableLibraryLesson, "steps" | "title">) {
  const screens = steps.map((step, index) => {
    const words = readWords("exercise" in step ? step.exercise : step.content);
    return [`${index + 1}.`, ...words].join("\n");
  });

  return [title, ...screens].join("\n\n");
}
