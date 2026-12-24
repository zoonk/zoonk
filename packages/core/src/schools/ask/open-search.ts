import "server-only";
import { askSchoolNow } from "../access/run-school-capability";
import { nameCourses } from "../classes/name-courses";
import { type Words } from "../places/place-words-schema";
import { readName } from "../places/read-name";
import { getSchoolWords } from "../schools/get-school-words";
import { type SchoolAreas, getMyClassAreas } from "../schools/my-schools";
import { listClassNames } from "./list-class-names";

export type SearchClass = {
  areas: SchoolAreas;
  /** Whether they have the whole class, not one of its subjects. */
  hasAll: boolean;
  id: string;
  name: string;
  /** The subjects they have there. */
  subjects: { id: string; name: string }[];
};

export type SearchStart = { classes: SearchClass[]; words: Words | null };

/** What the search box knows before anybody types: this person's classes, and what the place calls things. */
export async function openSearch({
  language,
  schoolId,
}: {
  language: string;
  schoolId: string;
}): Promise<SearchStart> {
  const [answer, words] = await Promise.all([
    askSchoolNow(listClassNames, { schoolId }),
    getSchoolWords({ language, schoolId }),
  ]);

  if (answer.status !== "ready") {
    return { classes: [], words };
  }

  const { classes, languages } = answer.data;

  const [rights, subjects] = await Promise.all([
    getMyClassAreas({ classIds: classes.map(({ id }) => id), schoolId }),
    nameCourses(classes.flatMap((one) => one.subjects)),
  ]);

  const names = new Map(
    subjects.map(({ id, name }) => [id, readName({ language, languages, name })]),
  );

  return {
    classes: classes.map(({ id, name, subjects: inClass }) => {
      const { areas = {}, subjectIds = [] } = rights[id] ?? {};

      return {
        areas,
        hasAll: subjectIds === null,
        id,
        name,
        subjects: inClass
          .filter((subject) => subjectIds === null || subjectIds.includes(subject.id))
          .map((subject) => ({ id: subject.id, name: names.get(subject.id) ?? "" })),
      };
    }),
    words,
  };
}
