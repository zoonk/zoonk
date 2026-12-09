import "server-only";
import { type LearningEvent, type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { loadNextLevelOffer } from "../../goals/next-level-offer";
import { awardMilestones } from "../../milestones/award-milestones";
import { celebrateProgress } from "../../milestones/celebrate-progress";
import { readFinishedChapter } from "../../mind-maps/finished-chapters";
import { settleLessonRedo } from "../../plans/_utils/settle-lesson-redo";
import { MAX_PACE_FACTOR, MIN_PACE_FACTOR } from "../../plans/planner/plan-pace";
import { DEFAULT_LESSON_MINUTES } from "../../plans/planner/plan-units";
import { assembleStory, withLiveAwards } from "../../sessions/_utils/completion-story";
import { findDayLessonBlock } from "../../sessions/_utils/day-lesson-block";
import { refitSessionLessons } from "../../sessions/_utils/refit-session-lessons";
import { type ProgressChange } from "../../sessions/_utils/session-progress";
import { STUDY_SESSION_INCLUDE } from "../../sessions/_utils/study-session-access";
import { readBlockPayload } from "../../sessions/block-payload";
import { serializeStudyBlockCompletion } from "../../sessions/completion-contract";
import { completionStorySchema } from "../../sessions/completion-story-contract";
import { isOutsidePlanLesson } from "../../sessions/day-block";
import { NOTHING_REACHED } from "../../sessions/reached";
import { settleFinishedLesson } from "../../sessions/settle-finished-lesson";
import { oweDaySettlement } from "../../sessions/settle-owed-session-day";
import { basicStory, doneBeat, storyFactsSchema } from "../../sessions/story-facts";
import { type LibraryLessonCompletion } from "../contract";

export type RunCompletion = Omit<
  LibraryLessonCompletion,
  | "ceremony"
  | "certificates"
  | "finishedChapter"
  | "planReveal"
  | "reached"
  | "story"
  | "studyBlock"
>;

export type LessonProgress = { brainPower: ProgressChange; energy: ProgressChange };

export function isAskedRedoRun(run: Pick<LearningEvent, "contentIds">): boolean {
  return getString(run.contentIds, "askedRedoBlockId") !== null;
}

/** Caller must hold the learner's progress lock. */
export async function lockRunBlock({
  lessonId,
  now,
  run,
  timeZone,
  tx,
  userId,
}: {
  lessonId: string;
  now: Date;
  run: LearningEvent;
  timeZone: string;
  tx: TransactionClient;
  userId: string;
}) {
  const askedRedoBlockId = getString(run.contentIds, "askedRedoBlockId");

  // A stop stays open across days, so its lesson's block is the one to finish whenever it started.
  const ofStop = askedRedoBlockId
    ? null
    : await tx.studySessionBlock.findFirst({
        include: { session: { include: STUDY_SESSION_INCLUDE } },
        orderBy: { startedAt: "desc" },
        where: {
          kind: "learn",
          lessonId,
          session: { userId },
          status: "active",
          stop: { set: { finishedAt: null }, status: "todo" },
        },
      });

  const found =
    ofStop ??
    (await findDayLessonBlock({
      askedRedoBlockId,
      client: tx,
      lessonId,
      now,
      runStartedAt: run.startedAt,
      timeZone,
      userId,
    }));

  if (!found) {
    return null;
  }

  await tx.$queryRaw`SELECT id FROM study_session_blocks WHERE id = ${found.id}::uuid FOR UPDATE`;
  const block = await tx.studySessionBlock.findUnique({ where: { id: found.id } });

  return block && { ...block, session: found.session };
}

type RunBlock = NonNullable<Awaited<ReturnType<typeof lockRunBlock>>>;

/** A finished block refits the session's lessons left, unless it was an extra or a reinforcement. */
export async function refitAfterMainBlock(
  tx: TransactionClient,
  { block }: { block: RunBlock },
): Promise<void> {
  const payload = readBlockPayload(block);

  if (payload.extra || isOutsidePlanLesson(payload)) {
    return;
  }

  await refitSessionLessons(tx, { completedBlockId: block.id, sessionId: block.sessionId });
}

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

/** Commits the block with the run that finished it and the Brain Power it paid, and owes its day's settlement, so a request that fails or ends before settling still leaves the block done, its day settled and its milestones awarded. */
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
  if (block.status !== "active" && block.status !== "pending") {
    return false;
  }

  const current = await tx.studySessionBlock.findUniqueOrThrow({
    select: { payload: true },
    where: { id: block.id },
  });

  const payload = readBlockPayload(current);

  const raw =
    payload.timing?.recordedMs !== undefined && block.lessonId
      ? await tx.lesson.findUnique({
          select: { estimatedMinutes: true },
          where: { id: block.lessonId },
        })
      : null;

  const rawMinutes = raw?.estimatedMinutes || DEFAULT_LESSON_MINUTES;

  const creditedMinutes =
    payload.timing?.recordedMs === undefined
      ? (block.estimatedMinutes ?? 0)
      : Math.max(
          rawMinutes * MIN_PACE_FACTOR,
          Math.min(rawMinutes * MAX_PACE_FACTOR, payload.timing.recordedMs / MS_PER_MINUTE),
        );

  await tx.studySessionBlock.update({
    data: {
      brainPower: brainPower.after - brainPower.before,
      completedAt: now,
      payload: { ...payload, creditedMinutes, milestoneReward: { bossWon: false, brainPower } },
      status: "completed",
    },
    where: { id: block.id },
  });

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

  await oweDaySettlement(tx, { block, timeZone, userId });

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

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM learning_events WHERE id = ${id}::uuid FOR UPDATE`;

    const row = await tx.learningEvent.findUniqueOrThrow({
      select: { contentIds: true },
      where: { id },
    });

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

    await tx.learningEvent.update({ data: { contentIds: { ...latest, story } }, where: { id } });
    return story;
  });
}

/** Repeated completions return the same moment; a run that finished no block celebrates on its own. */
export async function withStudyBlock({
  completion,
  progress,
  runId,
  timeZone,
  userId,
}: {
  completion: RunCompletion;
  /** Supply only when this request closed the run. */
  progress?: LessonProgress;
  runId: string;
  timeZone: string;
  userId: string;
}): Promise<Omit<LibraryLessonCompletion, "planReveal">> {
  const run = await prisma.learningEvent.findUniqueOrThrow({ where: { id: runId } });
  const blockId = getString(run.contentIds, "studySessionBlockId");

  const [studyBlock, finishedChapter] = await Promise.all([
    blockId ? settleFinishedLesson({ blockId, energy: progress?.energy, timeZone, userId }) : null,
    readFinishedChapter(run.contentIds),
  ]);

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
        chapter: finishedChapter,
        completionId: runId,
        opening: doneBeat({
          brainPower: completion.brainPower,
          completionId: runId,
          correct: completion.correctCount,
          seconds: completion.seconds,
          taskKind: "learn",
          total: completion.correctCount + completion.incorrectCount,
        }),
      }),
    userId,
  });

  return { ...completion, ...celebration, finishedChapter, story, studyBlock: null };
}
