/** Text after a hyphen stays on its line, so "high-level" never takes two colors. */
const WORD_JOINER = "\u2060";

/** A longer word can be wider than a lesson's card, such as "Momentum-space", so it parts at its hyphen. */
const FITS_A_LINE = 13;

function joinHyphens(word: string) {
  return word.length <= FITS_A_LINE ? word.replaceAll("-", `-${WORD_JOINER}`) : word;
}

/** A course's, chapter's or lesson's own name: its first line in the ink, the others in the accent. */
export function TwoToneName({ name }: { name: string }) {
  return (
    <span className="st-two-tone">
      {name
        .split(" ")
        .map((word) => joinHyphens(word))
        .join(" ")}
    </span>
  );
}
