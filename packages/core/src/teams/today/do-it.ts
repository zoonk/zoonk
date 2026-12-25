import { tables } from "@zoonk/db";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { finishWork, startWork } from "../work/finish-work";

const TICKED = new Set(["meeting", "news", "task"]);

export const tickWork = defineOwnChange({
  input: z.strictObject({ workId: uuidSchema() }),
  name: "tickWork",
  output: z.object({ isDone: z.boolean() }),
  run: async ({ actor, db, now, tx }, { workId }) => {
    const work = await db.query.teamsWorks.findFirst({ where: { id: workId } });

    if (!work || !TICKED.has(work.kind)) {
      return notThere();
    }

    const { organizationId } = actor;
    const answer = await finishWork(tx, { facts: { ticked: true }, now, organizationId, workId });

    return answer.status === "open" && answer.waitsFor.includes("confirmation")
      ? refuse("somebodyChecks")
      : { isDone: answer.status === "done" };
  },
});

/** A language is learned on their own Zoonk. The company sees that they started, and nothing after. */
export const startLanguage = defineOwnChange({
  input: z.strictObject({ workId: uuidSchema() }),
  name: "startLanguage",
  output: z.object({ language: z.string() }),
  run: async ({ actor, db, now, tx }, { workId }) => {
    const work = await db.query.teamsWorks.findFirst({ where: { id: workId, kind: "language" } });

    const assignment = work
      ? await db.query.teamsAssignments.findFirst({ where: { id: work.assignmentId } })
      : null;

    if (!assignment?.language) {
      return notThere();
    }

    await startWork(tx, {
      language: null,
      now,
      organizationId: actor.organizationId,
      plannedMinutes: null,
      workId,
    });

    return { language: assignment.language };
  },
});

export const seeAnswer = defineOwnChange({
  input: z.strictObject({ id: uuidSchema(), kind: z.enum(["note", "practice"]) }),
  name: "seeAnswer",
  output: z.object({ isSeen: z.boolean() }),
  run: async ({ db, now }, { id, kind }) => {
    const table = kind === "note" ? tables.teamsNotes : tables.teamsShownPractices;
    const { rowCount } = await db.update(table).set({ answerSeenAt: now }).where({ id });
    return rowCount ? { isSeen: true } : notThere();
  },
});
