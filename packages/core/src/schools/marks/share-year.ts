import "server-only";
import { matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { holdClassYear, holdYearEnds } from "./hold-class-year";
import { sharingSchema, showSharing } from "./plan-sharing";
import { shareResults, takeBackResults } from "./share-results";

const ofClass = z.strictObject({ classId: uuidSchema() });
const wholeClass = ({ classId }: { classId: string }) => ({ wholeClass: classId });

/** How each student of a class ended the year, at the school's calm hour, once all of it is closed. */
export const shareYear = defineSchoolChange({
  alsoChanges: ["learning", "results"],
  area: "marks",
  input: ofClass.extend({ expectedTime: z.iso.datetime().optional() }),
  name: "shareYear",
  output: sharingSchema,
  run: async ({ db, may, now, school }, { classId, expectedTime }) => {
    const ends = await holdYearEnds({ classId, db, may, now, school });

    if (ends.length === 0 || ends.some(({ isClosed }) => !isClosed)) {
      return refuse("notClosed");
    }

    const hours = ends.map(({ saved }) => saved?.studentSeesAt ?? null).filter((at) => at !== null);
    const [first] = hours.toSorted((a, b) => a.getTime() - b.getTime());

    // Pressed twice, everyone keeps the hour they have.
    if (first && hours.length === ends.length) {
      const already = showSharing(first);
      return { after: { studentSeesAt: already.studentSeesAt }, before: null, output: already };
    }

    const { studentSeesAt } = await shareResults({
      db,
      expectedTime,
      now,
      school,
      shared: { yearOfClassId: classId },
    });

    const shown = showSharing(studentSeesAt);
    return { after: { studentSeesAt: shown.studentSeesAt }, before: null, output: shown };
  },
  target: wholeClass,
});

export const takeBackYear = defineSchoolChange({
  alsoChanges: ["learning", "results"],
  area: "marks",
  input: ofClass,
  name: "takeBackYear",
  output: z.object({}),
  run: async ({ db, may, now }, { classId }) => {
    await holdClassYear({ classId, db, may });

    const seen = await db.$count(
      tables.termResults,
      matching.termResults({
        classId,
        classSubjectId: { isNull: true },
        firstSeenAt: { isNotNull: true },
        termKey: { isNull: true },
      }),
    );

    if (seen > 0) {
      return refuse("alreadySeen");
    }

    return takeBackResults({ db, now, shared: { yearOfClassId: classId } });
  },
  target: wholeClass,
});
