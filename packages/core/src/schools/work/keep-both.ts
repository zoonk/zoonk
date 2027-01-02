const BETWEEN = "\n\n";
/** Letters, marks, digits, and the halves an emoji is made of. */
const IN_WORD = /[\p{L}\p{M}\p{N}\p{Cs}\u200D]/u;

type Written = {
  atSchool: string;
  /** What the page knew the school had: first what it last read or was answered with, then any it sent with no answer. */
  over: readonly string[];
  text: string;
};

/** Whether nothing at the school is news to the page that wrote `text`, so `text` may take its place. */
export function knowsText({ atSchool, over, text }: Written): boolean {
  return over.includes(atSchool) || text.startsWith(atSchool);
}

/** How much of `text` starts the same as `other`, up to a whole word. */
function countShared(text: string, other: string): number {
  let at = 0;

  while (at < text.length && text[at] === other[at]) {
    at += 1;
  }

  if (at === text.length || !IN_WORD.test(text.charAt(at) + other.charAt(at))) {
    return at;
  }

  while (at > 0 && IN_WORD.test(text.charAt(at - 1))) {
    at -= 1;
  }

  return at;
}

/**
 * The text to keep when a page saves. When another device wrote since, that's the school's own and then what's
 * new here: the start this page had already isn't said twice, and neither is what it added a moment ago and hasn't
 * heard about.
 */
export function keepBoth({ atSchool, over, text }: Written): string {
  if (knowsText({ atSchool, over, text })) {
    return text;
  }

  const [had = "", ...unanswered] = over;

  const getNew = (written: string) => written.slice(countShared(written, had)).trimStart();

  const added = unanswered
    .map((sent) => getNew(sent))
    .find((words) => words && `${BETWEEN}${atSchool}`.endsWith(`${BETWEEN}${words}`));

  const theirs = added ? atSchool.slice(0, -added.length).trimEnd() : atSchool;
  const mine = getNew(text);
  return theirs && mine ? `${theirs.trimEnd()}${BETWEEN}${mine}` : theirs || mine;
}
