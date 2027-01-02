import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { oweTallies } from "../results/owe-tallies";
import { toSchoolDay } from "../work/given-rows";
import { toJson } from "../work/to-json";
import { holdTest } from "./hold-test";
import { toClosing } from "./test-days";
import { type TestRules, sayWhichTest, timeSchema } from "./test-rules";

/**
 * Keeps a test on screens open until a later day, for whoever was away. It only ever goes later, so nobody loses
 * time they had: ending it sooner is `endTest`. One whose results went out stays closed, since the answers are
 * known by then.
 */
export const keepTestOpen = defineSchoolChange({
  alsoChanges: ["learning", "marks", "results"],
  area: "work",
  input: z.strictObject({
    assignmentId: uuidSchema(),
    day: z.iso.date(),
    /** Null for the whole of that day. */
    ends: timeSchema.nullable(),
  }),
  name: "keepTestOpen",
  output: z.object({}),
  run: async ({ db, now, school: { timeZone } }, { assignmentId, day, ends }) => {
    const { isGiven, row, rules } = await holdTest(db, assignmentId);
    const { dueAt, opensAt, resultsAt } = row;
    const closesAt = toClosing({ day, ends, timeZone });

    if (!isGiven || rules.way !== "screens" || !dueAt) {
      return refuse("notThere");
    }

    if (resultsAt) {
      return refuse("sharedAlready");
    }

    if (rules.window && day > rules.window.lastDay) {
      return refuse("outOfRound");
    }

    if (closesAt <= now || closesAt <= dueAt) {
      return refuse("dayPassed");
    }

    const isOverDays = rules.isOverDays || (opensAt && toSchoolDay(opensAt, timeZone) < day);

    foundRow(
      await db
        .update(tables.assignments)
        .set({
          dueAt: closesAt,
          rules: toJson({ ...rules, isOverDays: Boolean(isOverDays) } satisfies TestRules),
        })
        .where(eq(tables.assignments.id, assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    // With no clock of its own, a try goes on for as long as the test does.
    if (rules.minutes === null) {
      await db.execute(sql`
        UPDATE works SET ends_at = GREATEST(ends_at, ${closesAt}::timestamp)
        WHERE assignment_id = ${assignmentId}::uuid AND state = 'started'`);
    }

    // What was counted once it closed waits again.
    await oweTallies(db, { assignmentIds: [assignmentId] });

    return {
      after: { day, ...sayWhichTest(row) },
      before: { day: toSchoolDay(dueAt, timeZone) },
      output: {},
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
