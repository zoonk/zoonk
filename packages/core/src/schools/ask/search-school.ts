import "server-only";
import { askSchoolNow } from "../access/run-school-capability";
import { type FoundItem, findInLibrary } from "../library/find-in-library";
import { getMySchools } from "../schools/my-schools";
import { type FoundPerson, findPeople } from "./find-people";
import { matchWord, toWords } from "./words";

const MOST_ITEMS = 4;
const LONGEST_PART = 3;
const SHORTEST_CODE = 3;

export type SchoolSearch = { items: FoundItem[]; people: FoundPerson[] };

const NOTHING: SchoolSearch = { items: [], people: [] };

/** "EF06MA07", "EF 6 MA 7" and "6.RP.3", and never "6A" or a sentence with a number in it. */
function looksLikeCode(words: readonly string[]): boolean {
  const said = words.join("");

  return (
    said.length >= SHORTEST_CODE &&
    /\d/u.test(said) &&
    /\p{L}/u.test(said) &&
    words.every((word) => /\d/u.test(word) || word.length <= LONGEST_PART)
  );
}

/**
 * The library answers with its nearest, since a teacher there wants something to teach. Here somebody may be
 * after a person or a page, so only a topic that says every word shows.
 */
function saysAll({ title }: FoundItem, words: readonly string[]): boolean {
  const own = toWords(title);
  return words.every((typed) => own.some((word) => matchWord({ typed, word }) > 0));
}

/** What a school has under these words, as far as this person sees: its people, and what it teaches. */
export async function searchSchool({
  schoolId,
  typed,
}: {
  schoolId: string;
  typed: string;
}): Promise<SchoolSearch> {
  const mine = await getMySchools();
  const known = [mine?.current, ...(mine?.schools ?? [])];
  const school = known.find((one) => one?.id === schoolId);

  if (!school) {
    return NOTHING;
  }

  const words = toWords(typed);

  const [people, items] = await Promise.all([
    askSchoolNow(findPeople, { schoolId, typed }),
    words.length > 0 ? findInLibrary({ place: school.place, schoolId, typed }) : null,
  ]);

  const found = items?.status === "ready" ? items.data : [];
  const isCode = looksLikeCode(words);

  return {
    items: found.filter((item) => isCode || saysAll(item, words)).slice(0, MOST_ITEMS),
    people: people.status === "ready" ? people.data.people : [],
  };
}
