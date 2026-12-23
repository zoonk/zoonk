import "server-only";
import { type TeamsOwnPart } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { notThere, refuse } from "../access/teams-answer";
import { finishWork, startWork } from "../work/finish-work";
import { type OpenedCourse, countMinutes, findGiven, openCourse } from "./given";

/** What they did of an open course before somebody gave it, when all of it is done and none of the work is. */
export async function readDoneAlone(
  db: OwnDb,
  { lessons, training, work }: OpenedCourse,
): Promise<TeamsOwnPart[] | null> {
  if (!work || work.doneOn || lessons.some(({ part }) => part)) {
    return null;
  }

  const parts = await db.teamsOwnPart.findMany({
    where: { trainingId: training.id, workId: null },
  });

  return parts.length > 0 && parts.every(({ doneAt }) => doneAt) ? parts : null;
}

/** The company was never told they took it, so it counts only if they say so. */
export const countAlone = defineOwnChange({
  input: z.strictObject({ givenId: uuidSchema() }),
  name: "countAlone",
  output: z.object({ isDone: z.boolean() }),
  run: async ({ actor, db, now, tx }, { givenId }) => {
    const { organizationId } = actor;
    const given = await findGiven(db, givenId);
    const opened = given && (await openCourse({ client: tx, db, organizationId }, given));
    const parts = opened && (await readDoneAlone(db, opened));
    const [first] = parts ?? [];
    const workId = opened?.work?.id;

    if (!opened || !workId) {
      return notThere();
    }

    if (!parts || !first) {
      return refuse("nothingToCount");
    }

    const inWork = { now, organizationId, workId };

    await startWork(tx, {
      ...inWork,
      language: first.language,
      plannedMinutes: countMinutes(opened.lessons),
    });

    await db.teamsOwnPart.updateMany({
      data: { workId },
      where: { id: { in: parts.map(({ id }) => id) }, workId: null },
    });

    const isChecked = parts.some(({ isCheck }) => isCheck);

    const answer = await finishWork(tx, {
      ...inWork,
      facts: isChecked ? { check: { passed: true } } : {},
    });

    return { isDone: answer.status === "done" };
  },
});
