import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { oweTallies } from "../results/owe-tallies";
import { endTry } from "./end-try";
import { holdTest } from "./hold-test";
import { isTryOver } from "./test-clock";
import { sayWhichTest } from "./test-rules";

/**
 * Ends a test for the class: whoever is in the middle of it hands in what they said so far, a sheet with a
 * page missing counts as it is, and nobody starts it anymore. A term waits for this before it closes.
 */
export const endTest = defineSchoolChange({
  alsoChanges: ["learning", "marks", "results"],
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "endTest",
  output: z.object({ ended: z.int() }),
  run: async ({ db, now }, { assignmentId }) => {
    const {
      isGiven,
      row: { dueAt, enrollmentIds, opensAt, rules, title },
      rules: { way },
    } = await holdTest(db, assignmentId);

    if (!isGiven) {
      return refuse("notGiven");
    }

    const works = await db.query.works.findMany({ where: { assignmentId, state: "started" } });
    const going = works.filter((work) => !isTryOver({ closesAt: dueAt, now, work }));

    for (const { endsAt, id } of works) {
      const finishedAt = endsAt && endsAt < now ? endsAt : now;
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await endTry({ db, finishedAt, workId: id });
    }

    // Paper and cards are the teacher's to hand out, so only a screen has a door to close.
    if (way === "screens" && !(dueAt && dueAt < now)) {
      foundRow(
        await db
          .update(tables.assignments)
          .set({ dueAt: now, ...(opensAt && opensAt > now && { opensAt: now }) })
          .where(eq(tables.assignments.id, assignmentId))
          .returning({ id: tables.assignments.id }),
      );
    }

    // One over several days is counted once it closes.
    await oweTallies(db, { assignmentIds: [assignmentId] });

    return {
      after: { ended: going.length, ...sayWhichTest({ enrollmentIds, rules, title }) },
      before: null,
      output: { ended: going.length },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
