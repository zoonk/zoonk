/** Shorter texts fit over their answers, and in a folded passage's height: about eight lines at the narrowest width. */
const LONG_TEXT_CHARACTERS = 400;

export function isLongText(...texts: (string | null | undefined)[]): boolean {
  return texts.reduce((length, text) => length + (text?.length ?? 0), 0) >= LONG_TEXT_CHARACTERS;
}

/**
 * Whether a question gives the learner enough to look at for a side of a tablet (`QuestionPages`):
 * what its set shares, a picture, a chart or a long text. A title or a short line isn't, and sits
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
  return Boolean((set && !set.listening) || image || visual) || isLongText(context, question);
}
