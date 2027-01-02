import { sql, type tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { byClassName } from "../classes/class-order";
import { nameTeachersToday } from "../classes/name-teachers";
import { liveRole } from "../roles/role-rules";
import { readTestRules } from "../tests/test-rules";
import { toSchoolDay } from "../work/given-rows";
import { isHalfOver } from "./is-half-over";
import { COPY_COUNTS, isCopyIn } from "./list-copies";

const testLeftSchema = z.object({
  /** The classes that still have to take it, with whose each is. */
  classes: z.array(
    z.object({ assignmentId: z.string(), name: z.string(), teacher: z.string().nullable() }),
  ),
  done: z.int(),
  lastDay: z.iso.date(),
  of: z.int(),
  roundId: z.string(),
  title: z.string(),
});

/**
 * Tests many classes take, the school's own or its town's, that some class still has to: which ones, whose and until
 * when. While most of a test's days are still to come, nobody is late with it.
 */
export const seeTestsLeft = defineSchoolRead({
  area: "rounds",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeTestsLeft",
  output: z.object({ tests: z.array(testLeftSchema), today: z.iso.date() }),
  run: async ({ db, now, school: { timeZone } }) => {
    const today = toSchoolDay(now, timeZone);

    const rows = await db.query.assignments.findMany({
      columns: { id: true, rules: true, title: true },
      extras: { done: (row) => COPY_COUNTS.done(row, { now }), of: COPY_COUNTS.of },
      where: {
        RAW: ({ rules }: Pick<typeof tables.assignments, "rules">) =>
          sql`${rules} #>> '{window,lastDay}' >= ${today}`,
        roundTestId: { isNotNull: true },
      },
      with: {
        classSubject: {
          columns: {},
          with: {
            roles: { where: liveRole(now), with: { person: true } },
            schoolClass: {
              columns: { name: true },
              with: { roles: { where: liveRole(now), with: { person: true } } },
            },
          },
        },
      },
    });

    const copies = rows.flatMap(({ classSubject, id, rules, title, ...counts }) => {
      const { round, window } = readTestRules(rules);

      return round && window && isHalfOver({ ...window, today })
        ? [
            {
              assignmentId: id,
              isIn: isCopyIn(counts),
              lastDay: window.lastDay,
              name: classSubject.schoolClass.name,
              roundId: round.roundId,
              teacher: nameTeachersToday({
                ofClass: classSubject.schoolClass.roles,
                ofSubject: classSubject.roles,
              }),
              title: title ?? "",
            },
          ]
        : [];
    });

    const tests = [...Map.groupBy(copies, ({ roundId }) => roundId).values()].flatMap((own) => {
      const [first] = own;
      const left = own.filter(({ isIn }) => !isIn);

      return first && left.length > 0
        ? [
            {
              classes: left
                .map(({ assignmentId, name, teacher }) => ({ assignmentId, name, teacher }))
                .toSorted((a, b) => byClassName(a.name, b.name)),
              done: own.length - left.length,
              lastDay: first.lastDay,
              of: own.length,
              roundId: first.roundId,
              title: first.title,
            },
          ]
        : [];
    });

    return { tests: tests.toSorted((a, b) => a.lastDay.localeCompare(b.lastDay)), today };
  },
  // It names teachers, so it's for the school's own office and never its town's.
  target: ({ schoolId }) => ({ officeOf: schoolId }),
});

export type TestsLeft = z.output<typeof seeTestsLeft.output>;
