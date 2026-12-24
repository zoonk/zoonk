import { and, found, jsonAt, queryRows, sql } from "@zoonk/db";
import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { type FocusTiming, pauseTiming } from "../player/contracts/completion-duration";
import { readBlockPayload } from "../sessions/block-payload";
import { mergeLearningEventContentIds } from "../stats/record-learning-event";
import { getLearnerSession } from "../users/get-session";
import { readRunTiming } from "./_utils/lesson-clock";
import { findLessonRun, getRunStudySessionId } from "./_utils/lesson-runs";
import { type LessonClockInput, lessonClockInputSchema } from "./lesson-clock-contract";

export type LessonClockOutcome = { status: "updated" | "ignored" | "unauthorized" | "notFound" };

function moveClock({ timing, input }: { timing: FocusTiming | null; input: LessonClockInput }) {
  const clock = timing?.clock;

  if (
    !timing ||
    !clock ||
    clock.id !== input.clockId ||
    clock.runId !== input.runId ||
    input.sequence <= clock.sequence
  ) {
    return null;
  }

  const now = new Date();

  return {
    ...pauseTiming({ lesson: true, now, timing }),
    activeAt: input.state === "running" ? now.toISOString() : null,
    clock: { ...clock, sequence: input.sequence },
  };
}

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
      const current = await tx.orm.public.LearningEvent.where({ id: run.id }).firstOrThrow();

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

    const running = await tx.orm.public.StudySessionBlock.where((row, tools) =>
      and(
        row.kind.eq("learn"),
        row.lessonId.eq(lessonId),
        jsonAt(tools, row.payload, ["timing", "clock", "id"]).eq(input.clockId),
        row.session.some((sessionRow) => sessionRow.userId.eq(userId)),
        row.sessionId.eq(sessionId),
        row.status.eq("active"),
      ),
    ).first();

    if (!running) {
      return unchanged({ status: "ignored" as const });
    }

    await queryRows(
      sql`SELECT id FROM study_session_blocks WHERE id = ${running.id}::uuid FOR UPDATE`,
      {},
      tx,
    );

    const block = await tx.orm.public.StudySessionBlock.where({ id: running.id }).firstOrThrow();
    const payload = readBlockPayload(block);
    const timing = moveClock({ input, timing: payload.timing });

    if (!timing || block.status !== "active") {
      return unchanged({ status: "ignored" as const });
    }

    await found(
      tx.orm.public.StudySessionBlock.where({ id: block.id }).updateAll({
        payload: { ...payload, timing },
      }),
    );

    return { status: "updated" as const };
  });
}
