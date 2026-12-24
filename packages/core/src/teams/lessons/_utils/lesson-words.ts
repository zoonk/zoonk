import { type PlayableLibraryLesson } from "../../../lesson-player/playable-lesson";

/** What a screen says of itself and nobody reads. */
const UNSAID = new Set(["audience", "kind", "language", "template", "type", "url", "variant"]);

/** What somebody reads first, before the rest of a screen. */
const FIRST = ["title", "context", "question", "prompt", "text"];

function isSaid(key: string): boolean {
  return !UNSAID.has(key) && !/(?:^id|Ids?|Url)$/u.test(key);
}

function rank(key: string): number {
  const place = FIRST.indexOf(key);
  return place === -1 ? FIRST.length : place;
}

function isChoice(value: unknown): value is { isCorrect: boolean } {
  return typeof value === "object" && value !== null && "isCorrect" in value;
}

function readWords(value: unknown): string[] {
  if (typeof value === "string") {
    return value.trim() ? [value.trim()] : [];
  }

  if (Array.isArray(value)) {
    const items = value.map((item) => readWords(item));

    // Choices are laid out in another order each time a lesson loads, and the words are the same.
    return (
      value.some((item) => isChoice(item))
        ? items.toSorted((a, b) => a.join(",").localeCompare(b.join(",")))
        : items
    ).flat();
  }

  if (typeof value !== "object" || value === null) {
    return [];
  }

  const [first = "", ...others] = Object.entries(value)
    .filter(([key]) => isSaid(key))
    .toSorted(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .flatMap(([, item]) => readWords(item));

  const words = [isChoice(value) && value.isCorrect ? `✓ ${first}` : first, ...others];
  return words.filter(Boolean);
}

/** An exercise also holds what the player makes of it, such as its words shuffled. */
function readScreen(step: PlayableLibraryLesson["steps"][number]): string[] {
  if (!("exercise" in step)) {
    return readWords(step.content);
  }

  const { content, sentence, word } = step.exercise;

  return [
    ...readWords(content),
    ...readWords([sentence?.sentence, sentence?.translation, word?.word, word?.translation]),
  ];
}

/** Every word of a lesson at one version, screen by screen, as a proof keeps it for whoever asks years later. */
export function toLessonWords({ steps, title }: Pick<PlayableLibraryLesson, "steps" | "title">) {
  const screens = steps.map((step, index) => [`${index + 1}.`, ...readScreen(step)].join("\n"));
  return [title, ...screens].join("\n\n");
}
