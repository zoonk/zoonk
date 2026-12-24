import { type Place } from "../places/find-place";

type Named = { familyName: string | null; givenName: string };

/** Compares two students the way their school calls a roll. By number is by first name until they have one. */
export function getRollComparison({
  language,
  rollOrder,
}: {
  language: string | undefined;
  rollOrder: Place["rollOrder"];
}): (a: Named, b: Named) => number {
  const { compare } = new Intl.Collator(language, { numeric: true });

  const toText = ({ familyName, givenName }: Named) =>
    (rollOrder === "last-name" ? [familyName, givenName] : [givenName, familyName])
      .filter(Boolean)
      .join(" ");

  return (a, b) => compare(toText(a), toText(b));
}
