import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema } from "../places/place-schema";
import { listWritingSquares } from "./read-points";
import { askedTownSchema, readTown } from "./read-town";
import { nameTown, partSchema, toPart } from "./town-parts";
import { EVERY_DAY } from "./town-source";

const nameSchema = z.object({ key: z.string(), name: localizedSchema });

const townSchema = z.object({
  cells: z.array(
    partSchema.pick({ share: true }).extend({
      gradeKey: z.string(),
      /** Nothing was answered there, and it opens on how they write. */
      isWriting: z.boolean(),
      subjectKey: z.string(),
    }),
  ),
  grades: z.array(nameSchema.extend({ short: z.string() })),
  languages: z.array(z.string()),
  /** The tests it gave whose last day is over, the newest first. */
  rounds: z.array(z.object({ id: z.string(), title: z.string() })),
  source: z.string(),
  subjects: z.array(nameSchema),
});

export type TownResults = z.output<typeof townSchema>;

/** A town's schools in one picture, by grade and subject. */
export const seeTownResults = defineSchoolList({
  area: "results",
  complete: async (seen) => ({ ...seen, subjects: await nameCourses(seen.subjects) }),
  from: ({ schoolId }) => ({ town: schoolId }),
  input: askedTownSchema,
  name: "seeTownResults",
  output: townSchema,
  run: async (reading, asked) => {
    const read = await readTown(reading, { ...asked, isClose: false, square: null });

    return {
      ...nameTown(read),
      cells: [
        ...[
          ...Map.groupBy(
            read.counted,
            ({ gradeKey, subjectKey }) => `${gradeKey}:${subjectKey}`,
          ).values(),
        ].flatMap(([first, ...rest]) =>
          first
            ? [
                {
                  ...toPart([first, ...rest]),
                  gradeKey: first.gradeKey,
                  isWriting: false,
                  subjectKey: first.subjectKey,
                },
              ]
            : [],
        ),
        ...listWritingSquares(read.points, read.counted).map((one) => ({ ...one, share: null })),
      ],
      rounds: read.rounds.map(({ id, title }) => ({ id, title })),
      source: read.round?.id ?? EVERY_DAY,
    };
  },
});
