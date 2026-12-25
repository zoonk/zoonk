import "server-only";
import {
  type Filter,
  type LearningEvent,
  type TransactionClient,
  db,
  eq,
  foundRow,
  jsonAt,
  sql,
  tables,
} from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { loadNextLevelOffer } from "../../goals/next-level-offer";
import { awardMilestones } from "../../milestones/award-milestones";
import { celebrateProgress } from "../../milestones/celebrate-progress";
import { readFinishedChapter } from "../../mind-maps/finished-chapters";
import { settleLessonRedo } from "../../plans/_utils/settle-lesson-redo";
import { assembleStory, withLiveAwards } from "../../sessions/_utils/completion-story";
import { isOutsidePlanLesson } from "../../sessions/block-identity";
import { readBlockPayload } from "../../sessions/block-payload";
import { serializeStudyBlockCompletion } from "../../sessions/completion-contract";
import { completionStorySchema } from "../../sessions/completion-story-contract";
import { NOTHING_REACHED } from "../../sessions/reached";
import { settleFinishedLesson } from "../../sessions/settle-finished-lesson";
import { oweBlockCompletion } from "../../sessions/settle-owed-session-day";
import { basicStory, doneBeat, storyFactsSchema } from "../../sessions/story-facts";
import { type ProgressChange } from "../../stats/credit-activity";
import { type LibraryLessonCompletion } from "../contract";
import { getRunStudySessionId } from "./lesson-runs";

export type RunCompletion = Omit<
  LibraryLessonCompletion,
  | "ceremony"
  | "certificates"
  | "finishedChapter"
  | "onboardingMissions"
  | "planReveal"
  | "reached"
  | "story"
  | "studyBlock"
>;

export type LessonProgress = { brainPower: ProgressChange; energy: ProgressChange };

export function isAskedRedoRun(run: Pick<LearningEvent, "contentIds">): boolean {
  return getString(run.contentIds, "askedRedoBlockId") !== null;
}

const STOP_BLOCK_WHERE = ["planItemId", "returning"].map((field): Filter<"studySessionBlocks"> => ({
  RAW: (row) => jsonAt(row.payload, [field]).isNotNull(),
}));

/** Caller must hold the learner's progress lock. */
export async function lockRunBlock({
  lessonId,
  run,
  tx,
  userId,
}: {
  lessonId: string;
  run: LearningEvent;
  tx: TransactionClient;
  userId: string;
}) {
  const askedRedoBlockId = getString(run.contentIds, "askedRedoBlockId");

  const studySessionId = getRunStudySessionId(run);
  // A run opened outside the session can predate its block.
  const bound = studySessionId && getString(run.contentIds, "clockBlockId");

  const owner =
    bound && studySessionId
      ? { id: bound, sessionId: studySessionId }
      : { startedAt: { lte: run.startedAt } };

  const lesson = {
    kind: "learn",
    lessonId,
    session: { userId },
    status: "active",
  } satisfies Filter<"studySessionBlocks">;

  const include = { with: { session: true } } as const;

  const ofStop =
    askedRedoBlockId || bound
      ? null
      : await tx.query.studySessionBlocks.findFirst({
          ...include,
          orderBy: { startedAt: "desc" },
          where: { ...lesson, OR: STOP_BLOCK_WHERE },
        });

  const found =
    ofStop ??
    (await tx.query.studySessionBlocks.findFirst({
      ...include,
      orderBy: { startedAt: "desc" },
      where: {
        ...lesson,
        ...(askedRedoBlockId
          ? { RAW: (row) => jsonAt(row.payload, ["returning"]).eq("asked"), id: askedRedoBlockId }
          : { ...(studySessionId && { sessionId: studySessionId }), ...owner }),
      },
    }));

  // A block another sitting of this run's lesson already finished: it paid the study time.
  const settled =
    found ??
    (await tx.query.studySessionBlocks.findFirst({
      ...include,
      orderBy: { completedAt: "desc" },
      where: {
        ...lesson,
        completedAt: { gte: run.startedAt },
        ...owner,
        status: "completed",
        ...(askedRedoBlockId && { id: askedRedoBlockId }),
      },
    }));

  if (!settled) {
    return null;
  }

  await tx.execute(
    sql`SELECT id FROM study_session_blocks WHERE id = ${settled.id}::uuid FOR UPDATE`,
  );

  const block = await tx.query.studySessionBlocks.findFirst({ where: { id: settled.id } });

  return block ? { ...block, session: settled.session } : null;
}

type RunBlock = NonNullable<Awaited<ReturnType<typeof lockRunBlock>>>;

export function isOutsidePlanReplay({
  block,
  isReplay,
  run,
}: {
  block: RunBlock | null;
  isReplay: boolean;
  run: Pick<LearningEvent, "contentIds">;
}): boolean {
  return (
    isAskedRedoRun(run) ||
    (isReplay && block !== null && isOutsidePlanLesson(readBlockPayload(block)))
  );
}

/** Commits the block with the run that finished it and the Brain Power it paid, and owes the story and milestone settlement. */
export async function completeRunBlock(
  tx: TransactionClient,
  {
    block,
    brainPower,
    now,
    timeZone,
    userId,
  }: { block: RunBlock; brainPower: ProgressChange; now: Date; timeZone: string; userId: string },
): Promise<boolean> {
  if (block.status !== "active") {
    return false;
  }

  const current = foundRow(
    await tx.query.studySessionBlocks.findFirst({
      columns: { payload: true },
      where: { id: block.id },
    }),
  );

  const payload = readBlockPayload(current);

  foundRow(
    await tx
      .update(tables.studySessionBlocks)
      .set({
        brainPower: brainPower.after - brainPower.before,
        completedAt: now,
        payload: { ...payload, milestoneReward: { bossWon: false, brainPower } },
        status: "completed",
      })
      .where(eq(tables.studySessionBlocks.id, block.id))
      .returning({ id: tables.studySessionBlocks.id }),
  );

  if (payload.lessonRedoId && block.lessonId && block.session.goalId) {
    await settleLessonRedo(tx, {
      blockId: block.id,
      goalId: block.session.goalId,
      lessonId: block.lessonId,
      localDate: block.session.localDate,
      redoId: payload.lessonRedoId,
      userId,
    });
  }

  await oweBlockCompletion(tx, { block, timeZone, userId });

  return true;
}

async function keepStandaloneStory({
  contentIds,
  id,
  userId,
}: Pick<LearningEvent, "contentIds" | "id" | "userId">) {
  const content = isJsonObject(contentIds) ? contentIds : {};
  const cached = completionStorySchema.safeParse(content.story).data;
  const facts = storyFactsSchema.safeParse(content.storyFacts).data;

  if (cached || !facts) {
    return cached;
  }

  const offer = facts.finishedGoalId ? await loadNextLevelOffer(facts.finishedGoalId) : null;

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM learning_events WHERE id = ${id}::uuid FOR UPDATE`);

    const row = foundRow(
      await tx.query.learningEvents.findFirst({ columns: { contentIds: true }, where: { id } }),
    );

    const latest = isJsonObject(row.contentIds) ? row.contentIds : {};
    const stored = completionStorySchema.safeParse(latest.story).data;

    if (stored) {
      return stored;
    }

    const story = await assembleStory(tx, {
      completionId: id,
      facts,
      offer,
      progress: [facts],
      userId,
    });

    foundRow(
      await tx
        .update(tables.learningEvents)
        .set({ contentIds: { ...latest, story } })
        .where(eq(tables.learningEvents.id, id))
        .returning({ id: tables.learningEvents.id }),
    );

    return story;
  });
}

/** Repeated completions return the same moment; a run that finished no block celebrates on its own. */
export async function withStudyBlock({
  completion,
  progress,
  run,
  timeZone,
  userId,
}: {
  completion: RunCompletion;
  /** Supply only when this request closed the run. */
  progress?: LessonProgress;
  run: LearningEvent;
  timeZone: string;
  userId: string;
}): Promise<Omit<LibraryLessonCompletion, "onboardingMissions" | "planReveal">> {
  const runId = run.id;
  const blockId = getString(run.contentIds, "studySessionBlockId");
  const finishedChapter = await readFinishedChapter(run.contentIds);

  const studyBlock = blockId
    ? await settleFinishedLesson({
        blockId,
        energy: progress?.energy,
        saved: { finish: run, finishedChapter, totalBrainPower: completion.totalBrainPower },
        timeZone,
        userId,
      })
    : null;

  if (studyBlock) {
    return {
      ...completion,
      ceremony: null,
      certificates: [],
      finishedChapter,
      reached: NOTHING_REACHED,
      studyBlock: serializeStudyBlockCompletion(studyBlock),
    };
  }

  const content = isJsonObject(run.contentIds) ? run.contentIds : {};
  const facts = storyFactsSchema.safeParse(content.storyFacts).data;

  if (!progress && facts && !content.story) {
    await awardMilestones({ brainPower: facts.brainPower, userId });
  }

  const celebration = await celebrateProgress({ progress: progress ?? null, userId });
  const stored = await keepStandaloneStory(run);

  const story = await withLiveAwards({
    completedAt: run.endedAt,
    story:
      stored ??
      basicStory({
        completionId: runId,
        opening: doneBeat({
          brainPower: completion.brainPower,
          completionId: runId,
          correct: completion.correctCount,
          taskKind: "learn",
          total: completion.correctCount + completion.incorrectCount,
        }),
      }),
    timeZone,
    userId,
  });

  return { ...completion, ...celebration, finishedChapter, story, studyBlock: null };
}
