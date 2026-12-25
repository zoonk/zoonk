import "server-only";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SchoolAreas } from "../access/areas-schema";
import { askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { type Words } from "../places/place-words-schema";
import { readName } from "../places/read-name";
import { getSchoolWords } from "../schools/get-school-words";
import { getMyAreas, getMyClassAreas } from "../schools/my-schools";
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

export type SearchStart = {
  /** Whether a question about the school may be asked here. */
  asks: boolean;
  classes: SearchClass[];
  /** Whether they write down what a family says of the days ahead. */
  tellsAbsences: boolean;
  /** What the school's place calls its grades, terms and papers. */
  words: Words | null;
};

export const openSearchInput = z.strictObject({
  language: z.enum(SUPPORTED_LOCALES),
  schoolId: uuidSchema(),
});

/** What the search box knows before anybody types: this person's classes, and what the place calls things. */
export async function readSearchStart({
  language,
  schoolId,
}: z.output<typeof openSearchInput>): Promise<SchoolAnswer<SearchStart>> {
  const [answer, wide, words] = await Promise.all([
    askSchoolNow(listClassNames, { schoolId }),
    getMyAreas({ isWide: true, schoolId }),
    getSchoolWords({ language, schoolId }),
  ]);

  if (answer.status !== "ready") {
    return answer;
  }

  const { asks, classes, languages } = answer.data;
  const rights = await getMyClassAreas({ classIds: classes.map(({ id }) => id), schoolId });

  return {
    data: {
      asks,
      classes: classes.map(({ id, name, subjects }) => {
        const { areas = {}, subjectIds = [] } = rights[id] ?? {};

        return {
          areas,
          hasAll: subjectIds === null,
          id,
          name,
          subjects: subjects
            .filter((subject) => subjectIds === null || subjectIds.includes(subject.id))
            .map((subject) => ({
              id: subject.id,
              name: readName({ language, languages, name: subject.name }),
            })),
        };
      }),
      tellsAbsences: wide.attendance === "change",
      words,
    },
    status: answer.status,
  };
}
