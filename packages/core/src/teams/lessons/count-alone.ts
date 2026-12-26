import "server-only";
import { type TeamsOwnPart, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type OwnDb } from "../access/own-db";
import { notThere, refuse } from "../access/teams-answer";
import { finishWork, startWork } from "../work/finish-work";
import { type OpenedCourse, countMinutes, findGiven, openCourse } from "./given";

const COUNTS_FOR_DAYS = 365;

/**
 * When it's the same course: every lesson done, at the version it has now, in the last year. A law's course
 * is always taken from its start, since its time and its day are the proof.
 */
export async function readDoneAlone(
  db: OwnDb,
  { lessons, now, training, work }: OpenedCourse & { now: Date },
): Promise<TeamsOwnPart[] | null> {
  if (!work || work.doneOn || training.cardId || lessons.some(({ part }) => part)) {
    return null;
  }

  const parts = await db.query.teamsOwnParts.findMany({
    where: { trainingId: training.id, workId: { isNull: true } },
  });

  const since = new Date(now.getTime() - COUNTS_FOR_DAYS * MS_PER_DAY);

  const isSame = lessons.every(({ id, version }) =>
    parts.some(
      ({ doneAt, lessonId, lessonVersion }) =>
        lessonId === id && lessonVersion === version && doneAt !== null && doneAt >= since,
    ),
  );

  return isSame && parts.length === lessons.length && parts.length > 0 ? parts : null;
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
    const parts = opened && (await readDoneAlone(db, { ...opened, now }));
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

    await db
      .update(tables.teamsOwnParts)
      .set({ workId })
      .where(
        matching.teamsOwnParts({ id: { in: parts.map(({ id }) => id) }, workId: { isNull: true } }),
      );

    const isChecked = parts.some(({ isCheck }) => isCheck);

    const answer = await finishWork(tx, {
      ...inWork,
      facts: isChecked ? { check: { passed: true } } : {},
    });

    return { isDone: answer.status === "done" };
  },
});
