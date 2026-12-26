import { normalizeHeader } from "./column-words";
import { type KnownPerson } from "./find-change";
import { isUnspaced } from "./person-name";
import { type Sheet } from "./read-rows";

type Known = Pick<KnownPerson, "email" | "id" | "name">;

const ADDRESS_ENDS = /[\s<>"(),;]+/u;

function wordsOf(text: string): string[] {
  return normalizeHeader(text).split(" ").filter(Boolean);
}

/** The words of a name one after another, in the order the list writes them or with the last name first. */
function listOrders(words: readonly string[]): string[][] {
  const last = words.at(-1);

  return last !== undefined && words.length > 1
    ? [[...words], [last, ...words.slice(0, -1)]]
    : [[...words]];
}

/**
 * Whoever is written anywhere on a list, by their email or their name: on a sheet nobody was read from, in a note under
 * the table, or as somebody's lead.
 */
export function findSeen<Person extends Known>(
  sheets: readonly Sheet[],
  known: readonly Person[],
): Person[] {
  const cells = sheets.flatMap(({ rows }) => rows.flat()).filter((cell) => cell.trim() !== "");
  const addresses = new Set(cells.flatMap((cell) => cell.toLowerCase().split(ADDRESS_ENDS)));

  // Each is looked for only where its first word is, or a long list would be read once for everybody.
  const byWord = Map.groupBy(
    known.flatMap((person) => listOrders(wordsOf(person.name)).map((words) => ({ person, words }))),
    ({ words }) => words[0],
  );

  const unspaced = known.filter(({ name }) => isUnspaced(name));
  const seen = new Set(known.filter(({ email }) => email && addresses.has(email.toLowerCase())));

  // A name can stand over two cells, so a whole row is one text.
  for (const row of sheets.flatMap(({ rows }) => rows)) {
    const words = wordsOf(row.join(" "));

    for (const [at, word] of words.entries()) {
      for (const { person, words: name } of byWord.get(word) ?? []) {
        if (name.every((part, index) => words[at + index] === part)) {
          seen.add(person);
        }
      }
    }

    const text = unspaced.length > 0 ? words.join("") : "";

    for (const person of unspaced) {
      if (text.includes(wordsOf(person.name).join(""))) {
        seen.add(person);
      }
    }
  }

  return known.filter((person) => seen.has(person));
}
