import { diffWordsWithSpace } from "diff";
import { MarkedWords } from "./marked-words";

const BOLD = /\*\*(?<words>\S(?:.*?\S)?)\*\*/gu;

function withoutBold(text: string): string {
  return text.replaceAll(BOLD, "$<words>");
}

/** The words as people read them. The marks that make some bold show only when nothing else changed. */
function toRead({ after, before }: { after: string; before: string }) {
  const plain = { after: withoutBold(after), before: withoutBold(before) };
  return before !== after && plain.after === plain.before ? { after, before } : plain;
}

/** Below this share of words in common, two texts read better one after the other than interleaved. */
const REWRITTEN = 0.4;

function toParts({ after, before, isWhole }: { after: string; before: string; isWhole: boolean }) {
  const parts = diffWordsWithSpace(before, after);

  const kept = parts.reduce(
    (sum, { added, removed, value }) => sum + (added || removed ? 0 : value.length),
    0,
  );

  const isRewritten = isWhole || kept < Math.min(before.length, after.length) * REWRITTEN;

  return isRewritten
    ? [
        { added: false, removed: true, value: before },
        { added: true, removed: false, value: after },
      ]
    : parts;
}

/**
 * A text as it will read, with the words that go struck out and the new ones marked in place.
 * `isWhole` shows both in full, for what's read as one thing, such as an address.
 */
export function ChangedText({
  after,
  before,
  isWhole = false,
}: {
  after: string | null;
  before: string | null;
  isWhole?: boolean;
}) {
  const words = toRead({ after: after ?? "", before: before ?? "" });

  if (before === after) {
    return words.after;
  }

  const parts = toParts({ ...words, isWhole }).filter((part) => part.value !== "");

  return parts.map(({ added, removed, value }, index) => {
    const next = parts[index + 1];
    const gap = removed && next?.added && !/\s$/u.test(value) ? " " : null;

    if (!added && !removed) {
      return value;
    }

    return (
      // oxlint-disable-next-line react/no-array-index-key -- the parts never reorder
      <span key={index}>
        <MarkedWords kind={added ? "added" : "removed"} text={value} />
        {gap}
      </span>
    );
  });
}
