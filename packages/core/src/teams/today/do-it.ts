import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { finishWork, startWork } from "../work/finish-work";

const TICKED = new Set(["meeting", "news", "task"]);

/** They did it, met them or read what changed. One that somebody else checks waits for that person. */
export const tickWork = defineOwnChange({
  input: z.strictObject({ workId: uuidSchema() }),
  name: "tickWork",
  output: z.object({ isDone: z.boolean() }),
  run: async ({ actor, db, now, tx }, { workId }) => {
    const work = await db.teamsWork.findFirst({ where: { id: workId } });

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
    const work = await db.teamsWork.findFirst({ where: { id: workId, kind: "language" } });

    const assignment = work
      ? await db.teamsAssignment.findFirst({ where: { id: work.assignmentId } })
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

/** They read what somebody answered them, so it leaves Today. */
export const seeAnswer = defineOwnChange({
  input: z.strictObject({ id: uuidSchema(), kind: z.enum(["note", "practice"]) }),
  name: "seeAnswer",
  output: z.object({ isSeen: z.boolean() }),
  run: async ({ db, now }, { id, kind }) => {
    const table = kind === "note" ? db.teamsNote : db.teamsShownPractice;
    const { count } = await table.updateMany({ data: { answerSeenAt: now }, where: { id } });
    return count > 0 ? { isSeen: true } : notThere();
  },
});
