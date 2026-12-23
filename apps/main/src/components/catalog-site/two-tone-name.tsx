/** A short word that only leads to the next one, such as "de", "of" or "the". */
const JOINING_WORD = /^\p{Ll}{1,4}$/u;

/**
 * A course's, chapter's or lesson's own name as a poster's two lines, the second in the accent. It
 * parts at the space nearest the middle, taking a "de" or an "of" before it along; a name without a
 * space stays whole.
 */
export function TwoToneName({
  keepsJoining = true,
  name,
}: {
  /** Off for a question, whose short words are its verbs ("do you want"). */
  keepsJoining?: boolean;
  name: string;
}) {
  const words = name.split(" ");

  const [cut] = words
    .slice(1)
    .map((_, index) => {
      const first = words.slice(0, index + 1).join(" ").length;
      return { at: index + 1, gap: Math.abs(first - (name.length - first - 1)) };
    })
    .toSorted((one, other) => one.gap - other.gap);

  if (!cut) {
    return name;
  }

  const lastKept = keepsJoining
    ? words.slice(0, cut.at).findLastIndex((word) => !JOINING_WORD.test(word))
    : -1;

  const at = lastKept === -1 ? cut.at : lastKept + 1;

  return (
    <>
      {words.slice(0, at).join(" ")} <em>{words.slice(at).join(" ")}</em>
    </>
  );
}
