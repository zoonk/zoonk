import "server-only";
import { matching, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { readYearEnds } from "./judge-year";
import { sharingSchema, showSharing } from "./plan-sharing";
import { readMarkBook } from "./read-mark-book";
import { shareResults, takeBackResults } from "./share-results";

const ofClass = z.strictObject({ classId: uuidSchema() });
const wholeClass = ({ classId }: { classId: string }) => ({ wholeClass: classId });

/** How each student of a class ended the year, at the school's calm hour, once all of it is closed. */
export const shareYear = defineSchoolChange({
  alsoChanges: ["learning", "results"],
  area: "marks",
  input: ofClass,
  name: "shareYear",
  output: sharingSchema,
  run: async ({ db, may, now, school }, { classId }) => {
    if (!may("see", "results")) {
      return refuse("someoneAbove");
    }

    await db.execute(sql`SELECT id FROM school_classes WHERE id = ${classId}::uuid FOR UPDATE`);
    const ends = await readYearEnds({ book: await readMarkBook({ classId, db, now, school }), db });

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
    if (!may("see", "results")) {
      return refuse("someoneAbove");
    }

    await db.execute(sql`SELECT id FROM school_classes WHERE id = ${classId}::uuid FOR UPDATE`);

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

    await takeBackResults({ db, now, shared: { yearOfClassId: classId } });
    return { after: { shared: false }, before: { shared: true }, output: {} };
  },
  target: wholeClass,
});
