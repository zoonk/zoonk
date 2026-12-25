import "server-only";
import { eq, foundRow, jsonAt, sql, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { readBlockPayload } from "../sessions/block-payload";
import { mergeLearningEventContentIds } from "../stats/record-learning-event";
import { getLearnerSession } from "../users/get-session";
import { readRunTiming } from "./_utils/lesson-clock";
import { findLessonRun, getRunStudySessionId } from "./_utils/lesson-runs";
import { moveClock } from "./_utils/move-clock";
import { type LessonClockInput, lessonClockInputSchema } from "./lesson-clock-contract";

export type LessonClockOutcome = { status: "updated" | "ignored" | "unauthorized" | "notFound" };

/** Authorizes the run; stale, replayed and superseded clock transitions change nothing. */
export async function updateLessonClock({
  input: requestInput,
  lessonId,
}: {
  input: LessonClockInput;
  lessonId: string;
}): Promise<LessonClockOutcome> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const parsed = lessonClockInputSchema.safeParse(requestInput);

  if (!isUuid(lessonId) || !parsed.success) {
    return { status: "notFound" };
  }

  const input = parsed.data;
  const userId = session.user.id;

  const run = await findLessonRun({
    lessonId,
    organizationId: session.site?.organizationId,
    runId: input.runId,
    userId,
  });

  if (!run) {
    return { status: "notFound" };
  }

  const sessionId = getRunStudySessionId(run);

  if (run.endedAt) {
    return { status: "ignored" };
  }

  return writeLearnerChange({ userId }, async (tx) => {
    if (!sessionId) {
      const current = foundRow(await tx.query.learningEvents.findFirst({ where: { id: run.id } }));

      const timing =
        current.endedAt || getRunStudySessionId(current)
          ? null
          : moveClock({ input, timing: readRunTiming(current) });

      if (!timing) {
        return unchanged({ status: "ignored" as const });
      }

      await mergeLearningEventContentIds(tx, current.id, { timing });
      return { status: "updated" as const };
    }

    const found = await tx.query.studySessionBlocks.findFirst({
      where: {
        RAW: (row) => jsonAt(row.payload, ["timing", "clock", "id"]).eq(input.clockId),
        kind: "learn",
        lessonId,
        session: { userId },
        sessionId,
        status: "active",
      },
    });

    if (!found) {
      return unchanged({ status: "ignored" as const });
    }

    await tx.execute(
      sql`SELECT id FROM study_session_blocks WHERE id = ${found.id}::uuid FOR UPDATE`,
    );

    const block = foundRow(
      await tx.query.studySessionBlocks.findFirst({ where: { id: found.id } }),
    );

    const payload = readBlockPayload(block);
    const timing = moveClock({ input, timing: payload.timing });

    if (!timing || block.status !== "active") {
      return unchanged({ status: "ignored" as const });
    }

    foundRow(
      await tx
        .update(tables.studySessionBlocks)
        .set({ payload: { ...payload, timing } })
        .where(eq(tables.studySessionBlocks.id, block.id))
        .returning({ id: tables.studySessionBlocks.id }),
    );

    return { status: "updated" as const };
  });
}
