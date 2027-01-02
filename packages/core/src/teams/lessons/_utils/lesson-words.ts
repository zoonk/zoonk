import { type PlayableLibraryLesson } from "../../../lesson-player/playable-lesson";
import { drawnExplanationSchema } from "../../../library/drawings/drawn-contract";
import { linesOfDrawn } from "../../../library/drawings/words-of-drawn";

const UNSAID = new Set([
  "audience",
  "drawing",
  "icon",
  "kind",
  "language",
  "template",
  "type",
  "url",
  "variant",
]);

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

/** On a drawing or a tool, `text` says again in one piece what the screen shows in parts. */
function readDrawnScreen(value: object): string[] | null {
  const { drawn: shown, text: _text, title, ...rest }: Record<string, unknown> = { ...value };
  const drawn = drawnExplanationSchema.safeParse(shown);

  return drawn.success
    ? [...readWords(title), ...linesOfDrawn(drawn.data), ...readWords(rest)]
    : null;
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

  const drawn = readDrawnScreen(value);

  if (drawn) {
    return drawn;
  }

  const [first = "", ...others] = Object.entries(value)
    .filter(([key]) => isSaid(key))
    .toSorted(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .flatMap(([, item]) => readWords(item));

  const words = [isChoice(value) && value.isCorrect ? `✓ ${first}` : first, ...others];
  return words.filter(Boolean);
}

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

export function toLessonWords({ steps, title }: Pick<PlayableLibraryLesson, "steps" | "title">) {
  const screens = steps.map((step, index) => [`${index + 1}.`, ...readScreen(step)].join("\n"));
  return [title, ...screens].join("\n\n");
}
