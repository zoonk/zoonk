/**
 * A course's, chapter's or lesson's own name as a poster's two lines, the second in the accent. It
 * parts at the space nearest the middle; a name without one stays whole.
 */
export function TwoToneName({ name }: { name: string }) {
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

  return (
    <>
      {words.slice(0, cut.at).join(" ")} <em>{words.slice(cut.at).join(" ")}</em>
    </>
  );
}
