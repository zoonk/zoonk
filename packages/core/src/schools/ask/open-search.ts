import "server-only";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { schoolAreasSchema } from "../access/areas-schema";
import { askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { defineSchoolTask } from "../phone/define-school-task";
import { wordsSchema } from "../places/place-words-schema";
import { readName } from "../places/read-name";
import { getSchoolWords } from "../schools/get-school-words";
import { getMyClassAreas } from "../schools/my-schools";
import { listClassNames } from "./list-class-names";

const searchClassSchema = z.object({
  areas: schoolAreasSchema,
  /** Whether they have the whole class, not one of its subjects. */
  hasAll: z.boolean(),
  id: z.string(),
  name: z.string(),
  /** The subjects they have there. */
  subjects: z.array(z.object({ id: z.string(), name: z.string() })),
});

export type SearchClass = z.output<typeof searchClassSchema>;

const searchStartSchema = z.object({
  /** Whether a question about the school may be asked here. */
  asks: z.boolean(),
  classes: z.array(searchClassSchema),
  /** What the school's place calls its grades, terms and papers. */
  words: wordsSchema.nullable(),
});

export type SearchStart = z.output<typeof searchStartSchema>;

export const openSearchInput = z.strictObject({
  language: z.enum(SUPPORTED_LOCALES),
  schoolId: uuidSchema(),
});

/** What the search box knows before anybody types: this person's classes, and what the place calls things. */
export async function readSearchStart({
  language,
  schoolId,
}: z.output<typeof openSearchInput>): Promise<SchoolAnswer<SearchStart>> {
  const [answer, words] = await Promise.all([
    askSchoolNow(listClassNames, { schoolId }),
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
      words,
    },
    status: answer.status,
  };
}

export const openSearch = defineSchoolTask({
  input: openSearchInput,
  name: "openSearch",
  output: searchStartSchema,
  run: readSearchStart,
});
