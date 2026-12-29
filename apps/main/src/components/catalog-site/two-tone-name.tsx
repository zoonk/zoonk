/** Text after a hyphen stays on its line, so "afro-brasileira" never takes two colors. */
const WORD_JOINER = "\u2060";

/** A course's, chapter's or lesson's own name: its first line in the ink, the others in the accent. */
export function TwoToneName({ name }: { name: string }) {
  return <span className="st-two-tone">{name.replaceAll("-", `-${WORD_JOINER}`)}</span>;
}
