import "server-only";
import { getSchoolReader } from "../access/reader";
import { getWords } from "../places/place-words";
import { type Words } from "../places/place-words-schema";
import { findSchoolPlace } from "./school-place";

/** What this school's place calls its marks, grades and terms, for someone who's in it. */
export async function getSchoolWords({
  language,
  schoolId,
}: {
  language: string;
  schoolId: string;
}): Promise<Words | null> {
  "use cache: private";

  const reader = await getSchoolReader();
  const school = reader?.schools.find(({ id }) => id === schoolId);
  return school ? getWords({ language, place: findSchoolPlace(school) }) : null;
}
