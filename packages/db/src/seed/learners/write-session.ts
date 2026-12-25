import { type JsonObject } from "@zoonk/utils/json";
import {
  type AttemptEvidence,
  type Filter,
  type StudyBlockKind,
  eq,
  matching,
  tables,
} from "../../index";
import { localTimeFields } from "../_utils/dates";
import { seedId } from "../_utils/seed-id";
import { type SeedLearner } from "./types";
import { type LearnerScope, scopeDay } from "./write-goal";
import { writeTodayHistory } from "./write-history";
import { studyMoment, writeAttempts } from "./write-learning";

type SeedSession = NonNullable<SeedLearner["session"]>;

export type BuiltBlock = {
  canDo: string | null;
  estimatedMinutes: number;
  kind: StudyBlockKind;
  lessonId: string | null;
  payload: Readonly<Record<string, unknown>> & {
    capsules: readonly { itemIds: readonly string[]; lessonId: string | null; title: string }[];
    chapterId: string | null;
    drills: readonly { itemIds: readonly string[] }[];
    itemIds: readonly string[];
    title: string | null;
  };
};

export type BlockAnswer = {
  answer: JsonObject;
  evidence: AttemptEvidence | null;
  itemId: string;
  skillId: string;
};

export type BuiltDay = {
  /** By the block's position. */
  answers: ReadonlyMap<number, readonly BlockAnswer[]>;
  blocks: readonly BuiltBlock[];
  missions: JsonObject;
};

export type FinishedBlock = BuiltBlock & {
  answers: readonly BlockAnswer[];
  completedAt: Date;
  startedAt: Date;
};

export type SeededToday = {
  localDate: Date;
  now: Date;
  timeZone: string;
  /** The id the block at `position` gets: a math problem's numbers depend on its block. */
  blockId: (position: number) => string;
  sessionId: string;
  write: (day: BuiltDay) => Promise<FinishedBlock[]>;
};

function todaySessionId(learner: SeedLearner): string {
  return seedId(`learner:${learner.key}:session:today`);
}

function todayBlockId(learner: SeedLearner, position: number): string {
  return seedId(`learner:${learner.key}:session:today:block:${position}`);
}

function isMistakesRun(block: BuiltBlock): boolean {
  return Array.isArray(block.payload.mistakeIds) && block.payload.mistakeIds.length > 0;
}

/** No one finishes a lesson nobody has written, so the learner stops at its block. */
async function stopAtUnwrittenLesson(
  scope: LearnerScope,
  { blocks, session }: { blocks: readonly BuiltBlock[]; session: SeedSession },
): Promise<SeedSession> {
  const ordinary = blocks.filter((block) => !isMistakesRun(block));

  const written = await scope.db.query.lessons.findMany({
    columns: { id: true },
    where: {
      contentStatus: "completed",
      id: { in: ordinary.flatMap((block) => (block.lessonId ? [block.lessonId] : [])) },
    },
  });

  const writtenIds = new Set(written.map((lesson) => lesson.id));

  const unwritten = ordinary.findIndex(
    (block) => block.kind === "learn" && block.lessonId !== null && !writtenIds.has(block.lessonId),
  );

  return unwritten === -1
    ? session
    : { ...session, finished: Math.min(session.finished, unwritten) };
}

/** The learner stops at the mistakes run after their completed work, leaving its questions open. */
function orderOfStudy({
  blocks,
  session,
}: {
  blocks: readonly BuiltBlock[];
  session: SeedSession;
}) {
  const mistakes = blocks.filter((block) => isMistakesRun(block));

  if (mistakes.length === 0) {
    return { order: blocks, progress: session };
  }

  const ordinary = blocks.filter((block) => !isMistakesRun(block));
  const finished = Math.min(session.finished, ordinary.length);

  return {
    order: [...ordinary.slice(0, finished), ...mistakes, ...ordinary.slice(finished)],
    progress: { ...session, finished },
  };
}

function placeBlocks(
  scope: LearnerScope,
  { blocks, order, progress }: { blocks: readonly BuiltBlock[] } & ReturnType<typeof orderOfStudy>,
) {
  const minutesBefore = (turn: number) =>
    order.slice(0, turn).reduce((sum, block) => sum + block.estimatedMinutes, 0);

  return blocks.flatMap((block, position) => {
    const turn = order.indexOf(block);
    const completed = turn < progress.finished;
    const active = turn === progress.finished && progress.started;

    if (!completed && !active) {
      return [];
    }

    return [
      {
        // Seeded work resumes with a paused clock instead of counting the time since its start.
        block: active
          ? { ...block, payload: { ...block.payload, timing: { activeAt: null, elapsedMs: 0 } } }
          : block,
        completedAt: completed ? studyMoment(scope, 0, minutesBefore(turn + 1)) : null,
        finishedOn: completed ? scopeDay(scope, 0) : null,
        id: todayBlockId(scope.learner, position),
        position,
        startedAt: studyMoment(scope, 0, minutesBefore(turn)),
        status: completed ? ("completed" as const) : ("active" as const),
      },
    ];
  });
}

/** Clears earlier sessions, answers, mocks and writing admissions, so the session builder reads today as it began. */
export async function clearSessions(scope: LearnerScope, goalId: string): Promise<void> {
  const { learner, db, userId } = scope;

  const inSession = learner.attempts
    .filter((attempt) => attempt.inSession)
    .map((attempt) => seedId(`learner:${learner.key}:attempt:${attempt.key}`));

  // The seeded session keeps its id from run to run, whatever day an earlier run wrote it on.
  const sessions = {
    OR: [{ goalId, userId }, { id: todaySessionId(learner) }],
  } satisfies Filter<"studySessions">;

  // One after the other: deleting the session unlinks its answers, the rows the first delete takes.
  await db
    .delete(tables.attempts)
    .where(matching.attempts({ OR: [{ id: { in: [...inSession] } }, { studySession: sessions }] }));

  await db.delete(tables.mockExams).where(eq(tables.mockExams.goalId, goalId));
  await db.delete(tables.writingAdmissions).where(eq(tables.writingAdmissions.userId, userId));
  await db.delete(tables.studySessions).where(matching.studySessions(sessions));
}

function toBlockAttempts(
  scope: LearnerScope,
  { blocks, sessionId }: { blocks: readonly FinishedBlock[]; sessionId: string },
): (typeof tables.attempts.$inferInsert)[] {
  const { learner, userId } = scope;

  return blocks.flatMap(({ answers, completedAt, startedAt }) => {
    const step = (completedAt.getTime() - startedAt.getTime()) / (answers.length + 1);

    return answers.map(({ answer, evidence, itemId, skillId }, index) => {
      const answeredAt = new Date(startedAt.getTime() + step * (index + 1));

      return {
        answer,
        answeredAt,
        durationMs: Math.round(step),
        evidence,
        fromLesson: false,
        isCorrect: true,
        itemId,
        skillId,
        studySessionId: sessionId,
        userId,
        ...localTimeFields(answeredAt, learner.timeZone),
      };
    });
  });
}

/** The id is stable, so each run moves the seeded session to today. */
async function writeDay(
  scope: LearnerScope,
  { day, goalId, session }: { day: BuiltDay; goalId: string; session: SeedSession },
): Promise<FinishedBlock[]> {
  const { learner, db, userId } = scope;
  const id = todaySessionId(learner);
  const reached = await stopAtUnwrittenLesson(scope, { blocks: day.blocks, session });
  const { order, progress: seedProgress } = orderOfStudy({ blocks: day.blocks, session: reached });
  const placed = placeBlocks(scope, { blocks: day.blocks, order, progress: seedProgress });

  const finished = placed.flatMap(({ block, completedAt, position, startedAt: blockStart }) =>
    completedAt && blockStart
      ? [
          {
            ...block,
            answers: day.answers.get(position) ?? [],
            completedAt,
            position,
            startedAt: blockStart,
          },
        ]
      : [],
  );

  const brainPower = await writeTodayHistory(scope, { blocks: finished, goalId });

  const powerByPosition = new Map(
    finished.map(({ position }, index) => [position, brainPower[index]]),
  );

  await db
    .insert(tables.studySessions)
    .values({ goalId, id, localDate: scopeDay(scope, 0), missions: day.missions, userId });

  const attempts = toBlockAttempts(scope, { blocks: finished, sessionId: id });

  await Promise.all([
    db
      .insert(tables.studySessionBlocks)
      .values(
        placed.map(({ block, id: blockId, position, ...progress }) => ({
          ...block,
          ...progress,
          brainPower: powerByPosition.get(position) ?? 0,
          id: blockId,
          position,
          sessionId: id,
        })),
      ),
    writeAttempts(scope, { inSession: true, sessionId: id }),
    attempts.length > 0 && db.insert(tables.attempts).values(attempts),
  ]);

  return finished;
}

export function toSeededToday(
  scope: LearnerScope,
  { goalId, session }: { goalId: string; session: SeedSession },
): SeededToday {
  return {
    blockId: (position) => todayBlockId(scope.learner, position),
    localDate: scopeDay(scope, 0),
    now: scope.now,
    sessionId: todaySessionId(scope.learner),
    timeZone: scope.learner.timeZone,
    write: (day) => writeDay(scope, { day, goalId, session }),
  };
}
