import { toPairs } from "../../../library/sources/title-match";
import { normalizeHeader } from "../../joining/list/column-words";
import { isUnspaced } from "../../joining/list/person-name";

const MIN_WORD = 4;
const ENOUGH = 0.5;

/** `words` are the names it goes by, in each language. */
export type NamedTraining = { id: string; words: readonly string[] };

/** "NR-32" and "ISO 9001": a rule goes by its letters and its number, too short to be words of their own. */
const CODE = /(?<![\p{L}\p{N}])(?<letters>\p{L}{1,4}) ?(?<number>\d{1,5})(?![\p{L}\p{N}])/gu;

function toCodes(label: string): string[] {
  return [...label.matchAll(CODE)].map(
    ({ groups: { letters, number } = {} }) => `${letters}${number}`,
  );
}

/** A Japanese or Korean title has short words or none, so its characters are compared in pairs. */
function toWords(text: string): string[] {
  const label = normalizeHeader(text);

  const words = label.split(" ").flatMap((word) => {
    if (isUnspaced(word)) {
      return toPairs(word);
    }

    return word.length >= MIN_WORD ? [word] : [];
  });

  return [...new Set([...words, ...toCodes(label)])];
}

/** The one whose name shares enough words with what somebody typed. Null: none does. */
export function findLikeliest(
  title: string | null,
  places: readonly NamedTraining[],
): string | null {
  const said = new Set(toWords(title ?? ""));

  const [best] = places
    .map(({ id, words }) => {
      const shares = words.map((name) => {
        const all = toWords(name);
        const shared = all.filter((word) => said.has(word)).length;
        return all.length === 0 ? 0 : shared / Math.min(all.length, Math.max(1, said.size));
      });

      return { id, share: Math.max(0, ...shares) };
    })
    .toSorted((a, b) => b.share - a.share);

  return best && best.share >= ENOUGH ? best.id : null;
}
