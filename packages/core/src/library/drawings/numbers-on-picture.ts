import { type DrawnEdits } from "./drawn-lines";

const NUMBER = /\d+(?:[.,:]\d+)*/gu;

function numbersIn(text: string): string[] {
  return [...text.matchAll(NUMBER)].map(([number]) => number);
}

/** What was changed, by where it is, and the number its picture still shows. */
export type NumberLeft = { at: string; number: string };

function findLeft({
  after,
  before,
  shown,
}: {
  after: string;
  before: string;
  shown: ReadonlySet<string>;
}): string | null {
  const now = numbersIn(after);
  const was = numbersIn(before);
  const isAnother = now.some((number) => !was.includes(number));
  return (isAnother && was.find((number) => !now.includes(number) && shown.has(number))) || null;
}

/**
 * Where somebody changed a number its picture is drawn for. The picture's marks stand where the old one is, so a line
 * that says another would teach two rules at once. `shown` is every word on the picture.
 */
export function findNumbersLeft({
  before,
  edits: { onPicture, said },
  shown,
}: {
  /** What each line said, by where it is. */
  before: ReadonlyMap<string, string>;
  edits: Pick<DrawnEdits, "onPicture" | "said">;
  shown: readonly string[];
}): NumberLeft[] {
  const drawn = new Set(shown.flatMap((text) => numbersIn(text)));

  const changed = [
    ...Object.entries(said).map(([at, after]) => ({ after, at, before: before.get(at) ?? "" })),
    ...Object.entries(onPicture).map(([now, after]) => ({ after, at: now, before: now })),
  ];

  return changed.flatMap(({ after, at, before: was }) => {
    const number = findLeft({ after, before: was, shown: drawn });
    return number ? [{ at, number }] : [];
  });
}
