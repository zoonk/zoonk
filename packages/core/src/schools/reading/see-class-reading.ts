import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { findPlace } from "../places/find-place";
import { yearRulesSchema } from "../places/year-schema";
import { readAssignmentContent } from "../work/assignment-content";
import { findLatestTry } from "../work/work-decision";
import { listHardWords } from "./read-aloud";
import { readReading } from "./reading-place";

const MOST_HARD_WORDS = 5;
/** Two or more missed it, so it's the word's and not one child's. */
const FEWEST_MISSED = 2;

const classReadingSchema = z.object({
  hard: z.array(z.object({ personIds: z.array(z.string()), word: z.string() })),
  /** The middle half of students of this grade, where a large enough sample was published. */
  range: z.object({ from: z.int(), source: z.url(), to: z.int() }).nullable(),
  students: z.array(
    z.object({
      enrollmentId: z.string(),
      /** Null when it couldn't be heard well enough, so their teacher listens. */
      reading: z.object({ accuracy: z.number(), pace: z.int() }).nullable(),
    }),
  ),
  text: z.string(),
});

export type ClassReading = z.output<typeof classReadingSchema>;

const PARTS = ["start", "middle", "end"] as const;

/** Which third of the school year a day is in. */
function findPart({ day, ends, starts }: { day: string; ends: string; starts: string }) {
  const [from, to, at] = [starts, ends, day].map((date) => Date.parse(date));

  if (from === undefined || to === undefined || at === undefined) {
    return "middle";
  }

  const passed = (at - from) / (to - from);
  return PARTS[Math.min(PARTS.length - 1, Math.max(0, Math.floor(passed * PARTS.length)))] ?? "end";
}

/** How a class read one text: each one's own numbers, the words that were hard for several, no order. */
export const seeClassReading = defineSchoolRead({
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeClassReading",
  output: classReadingSchema.nullable(),
  run: async ({ db, school }, { assignmentId }) => {
    const { classSubject, content, createdAt, kind, works } = await db.assignment.findUniqueOrThrow(
      {
        include: {
          classSubject: { include: { schoolClass: { include: { year: true } } } },
          works: { where: { state: { not: "started" } } },
        },
        where: { id: assignmentId },
      },
    );

    if (kind !== "readAloud") {
      return null;
    }

    const { language, text } = readAssignmentContent({ content, kind });
    const { gradeKeys, year } = classSubject.schoolClass;
    const rules = yearRulesSchema.parse(year.rules);

    const latest = [...Map.groupBy(works, ({ enrollmentId }) => enrollmentId).values()].flatMap(
      (tries) => findLatestTry(tries) ?? [],
    );

    const read = latest.flatMap((work) => {
      const reading = readReading(work);
      return reading ? [{ ...work, reading }] : [];
    });

    const missed = Map.groupBy(
      read.flatMap(({ personId, reading }) =>
        listHardWords({ missed: reading.missed, text }).map((word) => ({ personId, word })),
      ),
      ({ word }) => word.toLowerCase(),
    );

    // A class of several grades has no one range to look at.
    const [grade] = gradeKeys.length === 1 ? gradeKeys : [];

    const pace = findPlace({ code: school.place }).readingPace?.find(
      (one) => one.language === language && grade !== undefined && one.for.includes(grade),
    );

    const range =
      pace?.[findPart({ day: createdAt.toISOString(), ends: rules.ends, starts: rules.starts })];

    return {
      hard: [...missed.values()]
        .filter((who) => who.length >= FEWEST_MISSED)
        .toSorted((a, b) => b.length - a.length)
        .slice(0, MOST_HARD_WORDS)
        .map((who) => ({
          personIds: who.map(({ personId }) => personId),
          word: who[0]?.word ?? "",
        })),
      range: pace && range ? { from: range[0], source: pace.source.url, to: range[1] } : null,
      students: read.map(({ enrollmentId, reading }) => ({
        enrollmentId,
        reading: reading.isSure
          ? { accuracy: (reading.read - reading.missed.length) / reading.read, pace: reading.pace }
          : null,
      })),
      text,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
