import "server-only";
import { type LearningEvent, type TransactionClient, prisma } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { loadNextLevelOffer } from "../../goals/next-level-offer";
import { awardMilestones } from "../../milestones/award-milestones";
import { celebrateProgress } from "../../milestones/celebrate-progress";
import { readFinishedChapter } from "../../mind-maps/finished-chapters";
import { settleLessonRedo } from "../../plans/_utils/settle-lesson-redo";
import { assembleStory, withLiveAwards } from "../../sessions/_utils/completion-story";
import { STUDY_SESSION_INCLUDE } from "../../sessions/_utils/study-session-access";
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

  const lesson = { kind: "learn", lessonId, session: { userId }, status: "active" } as const;
  const include = { session: { include: STUDY_SESSION_INCLUDE } };

  const ofStop =
    askedRedoBlockId || bound
      ? null
      : await tx.studySessionBlock.findFirst({
          include,
          orderBy: { startedAt: "desc" },
          where: { ...lesson, stop: { set: { finishedAt: null }, status: "todo" } },
        });

  const found =
    ofStop ??
    (await tx.studySessionBlock.findFirst({
      include,
      orderBy: { startedAt: "desc" },
      where: {
        ...lesson,
        ...(askedRedoBlockId
          ? { id: askedRedoBlockId, payload: { equals: "asked", path: ["returning"] } }
          : {
              ...(studySessionId && { sessionId: studySessionId }),
              ...owner,
              ...(!bound && { stop: null }),
            }),
      },
    }));

  // A block another sitting of this run's lesson already finished: it paid the study time.
  const settled =
    found ??
    (await tx.studySessionBlock.findFirst({
      include,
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

  await tx.$queryRaw`SELECT id FROM study_session_blocks WHERE id = ${settled.id}::uuid FOR UPDATE`;
  const block = await tx.studySessionBlock.findUnique({ where: { id: settled.id } });

  return block && { ...block, session: settled.session };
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

  const current = await tx.studySessionBlock.findUniqueOrThrow({
    select: { payload: true },
    where: { id: block.id },
  });

  const payload = readBlockPayload(current);

  await tx.studySessionBlock.update({
    data: {
      brainPower: brainPower.after - brainPower.before,
      completedAt: now,
      payload: { ...payload, milestoneReward: { bossWon: false, brainPower } },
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
          taskKind: "learn",
          total: completion.correctCount + completion.incorrectCount,
        }),
      }),
    timeZone,
    userId,
  });

  return { ...completion, ...celebration, finishedChapter, story, studyBlock: null };
}
