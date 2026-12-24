import { type SchoolFacts } from "../access/school-facts";
import { type Signing } from "../places/signing-schema";
import { findSchoolPlace } from "../schools/school-place";
import { type GivenQuestion } from "../work/assignment-content";

type Translator = Pick<Signing, "name" | "translator">;

/** What signs this language at a school. Null where nobody made one, and for a language it doesn't read. */
export function findSigning({
  language,
  school,
}: {
  language: string;
  school: Pick<SchoolFacts, "place" | "settings">;
}): Translator | null {
  const { signing } = findSchoolPlace(school);
  const [written] = language.split("-");

  return signing && signing.from === written
    ? { name: signing.name, translator: signing.translator }
    : null;
}

/**
 * The questions whose words may go to the translator: ours. What a teacher wrote may name a child, and those
 * words go nowhere.
 */
export function findSignedQuestions({
  questions,
  school,
}: {
  questions: readonly Pick<GivenQuestion, "id" | "itemId" | "language">[];
  school: Pick<SchoolFacts, "place" | "settings">;
}): { questionIds: string[]; signing: Translator } | null {
  const ours = questions.flatMap(({ id, itemId, language }) => {
    const signing = itemId === null ? null : findSigning({ language, school });
    return signing ? [{ id, signing }] : [];
  });

  const [first] = ours;
  return first ? { questionIds: ours.map(({ id }) => id), signing: first.signing } : null;
}
