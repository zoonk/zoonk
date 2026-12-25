import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { stepsOfVersion } from "../library/lessons/lesson-versions";
import { getLearnerSession } from "../users/get-session";
import { advanceLessonPlace } from "./_utils/advance-lesson-place";
import { findSittingVersion } from "./_utils/lesson-rows";
import { findLessonRun, loadProgressRuns } from "./_utils/lesson-runs";
import { practiceAnswers } from "./_utils/practice-answers";
import { readPlaces } from "./_utils/saved-place";
import { type LessonPlaceInput, lessonPlaceInputSchema } from "./lesson-place-contract";

export type LessonPlaceOutcome = { status: "updated" | "ignored" | "unauthorized" | "notFound" };

export async function updateLessonPlace({
  input,
  lessonId,
}: {
  input: LessonPlaceInput;
  lessonId: string;
}): Promise<LessonPlaceOutcome> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const parsed = lessonPlaceInputSchema.safeParse(input);

  if (!isUuid(lessonId) || !parsed.success) {
    return { status: "notFound" };
  }

  const { runId, place } = parsed.data;
  const userId = session.user.id;

  const outcome = await writeLearnerChange<LessonPlaceOutcome>({ userId }, async (tx) => {
    if (
      session.site &&
      !(await findLessonRun({
        client: tx,
        lessonId,
        organizationId: session.site.organizationId,
        runId,
        userId,
      }))
    ) {
      return unchanged({ status: "notFound" });
    }

    const runs = await loadProgressRuns({
      client: tx,
      lessonId,
      organizationId: session.site?.organizationId,
      until: new Date(),
      userId,
    });

    const run = runs.find((row) => row.id === runId);

    if (!run) {
      return unchanged({ status: "notFound" });
    }

    const places = readPlaces(runs, run);

    // A background fix may have replaced the version the learner plays: the place names it, and a
    // save from another version (a tab left open on it) never overwrites the one the sitting plays.
    const [placed, played] = await Promise.all([
      tx.query.steps.findFirst({
        columns: { version: true },
        where: { id: place.stepId, lessonId, staged: false },
      }),
      findSittingVersion({
        client: tx,
        completions: practiceAnswers(runs),
        lessonId,
        places,
        since: runs[0]?.startedAt ?? run.startedAt,
        userId,
      }),
    ]);

    if (!placed || (played !== null && placed.version !== played)) {
      return unchanged({ status: "ignored" });
    }

    const steps = await tx.query.steps.findMany({
      columns: { content: true, id: true, itemId: true, kind: true },
      orderBy: { position: "asc" },
      where: { lessonId, ...stepsOfVersion(placed.version) },
    });

    const next = advanceLessonPlace({ place, places, steps });

    if (!next) {
      return unchanged({ status: "ignored" });
    }

    foundRow(
      await tx
        .update(tables.learningEvents)
        .set({ place: next })
        .where(eq(tables.learningEvents.id, run.id))
        .returning({ id: tables.learningEvents.id }),
    );

    return { status: "updated" };
  });

  if (outcome.status === "updated") {
    revalidateCacheTags([getUserProgressCacheTag(userId)]);
  }

  return outcome;
}
