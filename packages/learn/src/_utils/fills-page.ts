import { isLongText } from "../questions/long-text";

/** A table's or a code block's, tall with few characters: more lines than fit over a question's answers. */
const TALL_TEXT_LINES = 8;

/** Whether what a question has the learner read is worth a side of a tablet. */
export function isLongReading(...texts: (string | null | undefined)[]): boolean {
  const text = texts.filter(Boolean).join("\n");

  return (
    isLongText(text) || text.split("\n").filter((line) => line.trim()).length >= TALL_TEXT_LINES
  );
}

/** Whether a question comes with something to read or look at, which its title then follows. A recording is heard, not read. */
export function questionHasSupport({
  context,
  image,
  set,
  visual,
}: {
  context?: string | null;
  image?: unknown;
  set?: { listening?: unknown } | null;
  visual?: unknown;
}): boolean {
  return Boolean(context || image || visual || (set && !set.listening));
}

/**
 * Whether a question gives the learner enough to look at for a side of a tablet (`QuestionPages`):
 * what its set shares, a picture, a chart or a long text or table. A title or a short line isn't, and sits
 * right over its answers.
 */
export function questionFillsPage({
  context,
  image,
  question,
  set,
  visual,
}: {
  context?: string | null;
  image?: unknown;
  question?: string | null;
  set?: { listening?: unknown } | null;
  visual?: unknown;
}): boolean {
  return Boolean((set && !set.listening) || image || visual) || isLongReading(context, question);
}
