import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { whySchema } from "../marks/change-closed";
import { holdClosedTest } from "../marks/settle-test";
import { followAnswers } from "../work/follow-answers";
import { holdTest } from "./hold-test";

/** Out of the way while two students' tries trade places. No test gives this many. */
const ASIDE = 1000;

type Owner = { id: string; personId: string };

/** The answers follow their try, whose student is part of what they point at. */
async function moveWork(db: SchoolsDb, workId: string, to: Owner, nth: number) {
  foundRow(
    await db
      .update(tables.works)
      .set({ enrollmentId: to.id, personId: to.personId, try: nth })
      .where(eq(tables.works.id, workId))
      .returning({ id: tables.works.id }),
  );
}

/**
 * Two students wrote on each other's sheet, or one on a classmate's who wasn't there. Every answer goes to
 * whoever gave it, and what each of them knows is worked out again.
 */
export const swapSheets = defineSchoolChange({
  alsoChanges: ["learning", "marks", "results"],
  area: "work",
  input: z
    .strictObject({
      assignmentId: uuidSchema(),
      fromId: uuidSchema(),
      toId: uuidSchema(),
      /** Only where it moves a mark in a term that's closed. */
      why: whySchema.optional(),
    })
    .refine(({ fromId, toId }) => fromId !== toId, "Two students"),
  name: "swapSheets",
  needsSecondStep: ({ why }) => why !== undefined,
  output: z.object({}),
  run: async ({ db, may, now, school, target }, { assignmentId, fromId, toId, why }) => {
    await holdTest(db, assignmentId);
    const closed = await holdClosedTest({ assignmentId, db, now, school });

    const [students, works] = [
      await db.query.enrollments.findMany({
        columns: { id: true, personId: true },
        where: { classId: target.classId ?? "", id: { in: [fromId, toId] } },
      }),
      await db.query.works.findMany({
        where: { assignmentId, enrollmentId: { in: [fromId, toId] }, try: 1 },
        with: { answers: { columns: { skillId: true, via: true } } },
      }),
    ];

    const from = students.find(({ id }) => id === fromId);
    const to = students.find(({ id }) => id === toId);
    const mine = works.find(({ enrollmentId }) => enrollmentId === fromId);
    const theirs = works.find(({ enrollmentId }) => enrollmentId === toId);

    if (!from || !to || !mine) {
      return refuse("notInClass");
    }

    // What someone answered on a screen, signed in as themselves, is theirs.
    if (works.some(({ answers }) => answers.some(({ via }) => via === "screen"))) {
      return refuse("onScreen");
    }

    if (theirs) {
      await moveWork(db, theirs.id, to, ASIDE);
    }

    await moveWork(db, mine.id, to, 1);

    if (theirs) {
      await moveWork(db, theirs.id, from, 1);
    }

    const skillIds = new Set(
      works.flatMap(({ answers }) => answers.flatMap(({ skillId }) => skillId ?? [])),
    );

    await followAnswers({
      assignmentIds: [assignmentId],
      db,
      pairs: [from, to].flatMap(({ personId }) =>
        [...skillIds].map((skillId) => ({ personId, skillId })),
      ),
      timeZone: school.timeZone,
    });

    const settled = await closed.settle({ mayChangeClosed: may("see", "results"), why });

    return {
      after: { fromId, toId, ...settled },
      before: { fromId: toId, toId: fromId },
      output: {},
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
