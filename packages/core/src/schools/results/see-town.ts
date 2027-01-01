import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema } from "../places/place-schema";
import { addWriting } from "./read-points";
import { askedTownSchema, readTown } from "./read-town";
import { countWhoTook, nameTown, partSchema, toPart, toParts } from "./town-parts";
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
  /** How many schools the numbers are from. */
  schools: z.int(),
  source: z.string(),
  /** How many students they're from. Null for a handful. */
  students: z.int().nullable(),
  subjects: z.array(nameSchema),
});

export type TownResults = z.output<typeof townSchema>;

type Town = Awaited<ReturnType<typeof readTown>>;

/** The grades and subjects this school has, and nothing of another's. */
const keepSchool = ({ counted, points, ...town }: Town, insideId: string): Town => ({
  ...town,
  counted: counted.filter(({ schoolId }) => schoolId === insideId),
  points: points.filter(({ schoolId }) => schoolId === insideId),
});

/** One school's number is left out where the town's own would give a smaller school away. */
function readOne({
  insideId,
  rows,
  square: { gradeKey, subjectKey },
}: {
  insideId: string;
  rows: Town["counted"];
  square: Town["counted"][number];
}) {
  const alike = rows.filter((row) => row.gradeKey === gradeKey && row.subjectKey === subjectKey);
  return toParts(alike).get(insideId) ?? { change: null, share: null };
}

/** A town's schools in one picture, by grade and subject, or one of them by itself. */
export const seeTownResults = defineSchoolList({
  area: "results",
  complete: async (seen) => ({ ...seen, subjects: await nameCourses(seen.subjects) }),
  from: ({ schoolId }) => ({ town: schoolId }),
  input: askedTownSchema.extend({
    insideId: uuidSchema().nullable().default(null).describe("One of the town's schools"),
  }),
  name: "seeTownResults",
  output: townSchema,
  run: async (reading, { insideId, ...asked }) => {
    const town = await readTown(reading, { ...asked, isClose: false, square: null });
    const read = insideId ? keepSchool(town, insideId) : town;

    const { squares, writing } = addWriting(
      [
        ...Map.groupBy(
          read.counted,
          ({ gradeKey, subjectKey }) => `${gradeKey}:${subjectKey}`,
        ).values(),
      ].flatMap(([first, ...rest]) =>
        first
          ? [
              {
                ...(insideId
                  ? readOne({ insideId, rows: town.counted, square: first })
                  : toPart([first, ...rest])),
                gradeKey: first.gradeKey,
                isWriting: false,
                subjectKey: first.subjectKey,
              },
            ]
          : [],
      ),
      town.points,
      insideId,
    );

    return {
      ...nameTown({ ...read, squares: [...read.counted, ...read.points] }),
      cells: [...squares, ...writing],
      rounds: read.rounds.map(({ id, title }) => ({ id, title })),
      schools: new Set(read.counted.map(({ schoolId }) => schoolId)).size,
      source: read.round?.id ?? EVERY_DAY,
      students: countWhoTook(read.counted),
    };
  },
});
